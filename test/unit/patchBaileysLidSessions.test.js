import { describe, expect, it } from 'vitest';
import { patchMessagesSend } from '../../scripts/patch-baileys-lid-sessions.js';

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
