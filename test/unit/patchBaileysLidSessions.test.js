import { describe, expect, it } from 'vitest';
import { patchMessagesSend, patchMessagesReceive, patchOfflineBatchDrain, isStaleBaileysMessageTimestamp } from '../../scripts/patch-baileys-lid-sessions.js';

const originalBlock = `await signalRepository.lidMapping.storeLIDPNMappings(lidResults.map(a => ({ lid: a.lid, pn: a.id })))
try {
    const lids = lidResults.map(a => a.lid);
    if (lids.length) {
        await assertSessions(lids);
    }
} catch (error) {
    logger.warn({ error, count: lidResults.length }, 'failed to assert sessions for newly mapped LIDs');
}`;

const legacyPatchedBlock = `const stored = await signalRepository.lidMapping.storeLIDPNMappings(lidResults.map(a => ({ lid: a.lid, pn: a.id })))
// [ForgeGuard] refresh sessions only for newly mapped LIDs
                const lids = lidResults.map(a => a.lid);
                const newLidUsers = new Set(stored.map(pair => pair.lidUser));
                const isNewlyMapped = lid => newLidUsers.has(jidDecode(lid)?.user ?? '');
                const newLids = lids.filter(isNewlyMapped);
                const knownLids = lids.filter(lid => !isNewlyMapped(lid));

                // Force-refresh only new or changed PN↔LID mappings. Known LIDs use
                // normal validation so existing sessions are reused rather than rebuilt.
                if (newLids.length) {
                    try {
                        await assertSessions(newLids, true);
                    } catch (error) {
                        logger.warn({ error, count: newLids.length }, 'failed to assert sessions for newly mapped LIDs');
                    }
                }
                if (knownLids.length) {
                    try {
                        await assertSessions(knownLids);
                    } catch (error) {
                        logger.warn({ error, count: knownLids.length }, 'failed to assert sessions for known LIDs');
                    }
                }`;

describe('patchMessagesSend', () => {
    it('only bootstraps sessions for newly mapped LIDs on an unpatched Baileys source', () => {
        const result = patchMessagesSend(originalBlock);
        expect(result.changed).toBe(true);
        expect(result.source).toContain('const newLids = lids.filter');
        expect(result.source).toContain('await assertSessions(newLids, true)');
        expect(result.source).not.toContain('assertSessions(knownLids)');
        expect(result.source).not.toContain('assertSessions(lids)');
    });

    it('upgrades the previous ForgeGuard patch without retaining known-LID revalidation', () => {
        const result = patchMessagesSend(legacyPatchedBlock);
        expect(result.changed).toBe(true);
        expect(result.source).toContain('[ForgeGuard] avoid redundant known-LID session revalidation');
        expect(result.source).not.toContain('assertSessions(knownLids)');
        expect(result.source).not.toContain('const knownLids');
    });

    it('is idempotent after the optimized patch is applied', () => {
        const first = patchMessagesSend(originalBlock);
        const second = patchMessagesSend(first.source);
        expect(second.changed).toBe(false);
        expect(second.source).toBe(first.source);
    });
});



const originalOfflinePreviewSource = `const socketEndHandlers = [];
ws.on('CB:ib,,offline_preview', async (node) => {
    logger.info('offline preview received', JSON.stringify(node))
    await sendNode({
        tag: 'ib',
        attrs: {},
        content: [{ tag: 'offline_batch', attrs: { count: '100' } }]
    })
})
ws.on('CB:ib,,offline', (node) => {
    const child = getBinaryNodeChild(node, 'offline')
    ev.emit('connection.update', { receivedPendingNotifications: true })
})`;

const originalReceiveSource = `import { makeMutex } from '../Utils/make-mutex';
const handleMessage = async (node) => {
    const encNode = getBinaryNodeChild(node, 'enc');
    upsertMessage(msg, node.attrs.offline ? 'append' : 'notify');
};
const handleCall = async attrs => ({ offline: !!attrs.offline });
const processNode = async node => {
    const isOffline = !!node.attrs.offline;
};
await sendRetryRequest(node, !encNode);
const sendRetryRequest = async node => {
    const fromJid = node.attrs.from;
};`;


describe('patchOfflineBatchDrain', () => {
    it('retries 100-item offline batches using the preview count and a bounded per-connection cap', () => {
        const result = patchOfflineBatchDrain(originalOfflinePreviewSource);
        expect(result.changed).toBe(true);
        expect(result.source).toContain('[ForgeGuard] bounded offline batch drain');
        expect(result.source).toContain('const OFFLINE_BATCH_RETRY_MS = 5000');
        expect(result.source).toContain('Math.ceil(offlineBatchPreviewCount / 100) + 2');
        expect(result.source).toContain('OFFLINE_BATCH_MAX_REQUESTS_PER_CONNECTION = 100');
        expect(result.source).toContain("ws.on('CB:ib,,offline'");
        expect(result.source).toContain('socketEndHandlers.push');
        expect(result.source).toContain('offline batch drain completed');
        expect(result.source).not.toContain("logger.info('offline preview received', JSON.stringify(node))");
    });

    it('is idempotent after the bounded offline batch drain is applied', () => {
        const first = patchOfflineBatchDrain(originalOfflinePreviewSource);
        const second = patchOfflineBatchDrain(first.source);
        expect(second.changed).toBe(false);
        expect(second.source).toBe(first.source);
    });

    it('fails safely when the upstream offline preview handler has changed', () => {
        expect(() => patchOfflineBatchDrain('ws.on(\'CB:ib,,offline_preview\', () => {})')).toThrow(/offline_preview handler was not found/);
    });
});

describe('patchMessagesReceive offline flag handling', () => {
    it('treats only explicit offline values as historical messages', () => {
        const result = patchMessagesReceive(originalReceiveSource);
        expect(result.changed).toBe(true);
        expect(result.source).toContain("[ForgeGuard] parse Baileys offline flag strictly");
        expect(result.source).toContain("node?.attrs?.offline === '1' || node?.attrs?.offline === 'true'");
        expect(result.source).toContain("isOfflineNode(node) ? 'append' : 'notify'");
        expect(result.source).toContain('const isOffline = isOfflineNode(node)');
        expect(result.source).toContain('offline: isOfflineNode({ attrs })');
        expect(result.source).not.toContain("node.attrs.offline ? 'append' : 'notify'");
        expect(result.source).not.toContain('const isOffline = !!node.attrs.offline');
    });

    it('is idempotent after strict offline flag normalization', () => {
        const first = patchMessagesReceive(originalReceiveSource);
        const second = patchMessagesReceive(first.source);
        expect(second.changed).toBe(false);
        expect(second.source).toBe(first.source);
    });

    it('does not classify offline="0" as an offline event', () => {
        const isOfflineNode = node => node?.attrs?.offline === '1' || node?.attrs?.offline === 'true';
        expect(isOfflineNode({ attrs: { offline: '0' } })).toBe(false);
        expect(isOfflineNode({ attrs: { offline: '1' } })).toBe(true);
        expect(isOfflineNode({ attrs: { offline: 'true' } })).toBe(true);
        expect(isOfflineNode({ attrs: {} })).toBe(false);
    });
});


describe('pre-decrypt stale-message guard', () => {
    it('rejects message-node timestamps older than the 180-second inbound policy', () => {
        const now = 1_800_000_000_000;
        expect(isStaleBaileysMessageTimestamp(now / 1000 - 179, now)).toBe(false);
        expect(isStaleBaileysMessageTimestamp(now / 1000 - 180, now)).toBe(false);
        expect(isStaleBaileysMessageTimestamp(now / 1000 - 181, now)).toBe(true);
        expect(isStaleBaileysMessageTimestamp('not-a-timestamp', now)).toBe(false);
        expect(isStaleBaileysMessageTimestamp(now / 1000 + 30, now)).toBe(false);
    });

    it('acks stale message nodes before calling Signal decrypt', () => {
        const result = patchMessagesReceive(originalReceiveSource);
        expect(result.source).toContain('[ForgeGuard] reject stale messages before Signal decrypt');
        expect(result.source).toContain('const messageTimestampSeconds = Number(node?.attrs?.t)');
        expect(result.source).toContain('messageAgeSeconds > 180');
        expect(result.source).toContain('await sendMessageAck(node)');
        expect(result.source.indexOf('skipping stale inbound message before Signal decrypt'))
            .toBeLessThan(result.source.indexOf("const encNode = getBinaryNodeChild(node, 'enc')"));
    });
});
