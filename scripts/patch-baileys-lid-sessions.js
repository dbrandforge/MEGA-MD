import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export function patchMessagesSend(source) {
    const optimizedMarker = '[ForgeGuard] avoid redundant known-LID session revalidation';
    if (source.includes(optimizedMarker)) return { source, changed: false };

    const legacyMarker = '[ForgeGuard] refresh sessions only for newly mapped LIDs';
    const storeCall = 'await signalRepository.lidMapping.storeLIDPNMappings(lidResults.map(a => ({ lid: a.lid, pn: a.id })))';
    const replacement = [
        '// [ForgeGuard] avoid redundant known-LID session revalidation',
        '                const lids = lidResults.map(a => a.lid);',
        '                const newLidUsers = new Set(stored.map(pair => pair.lidUser));',
        "                const newLids = lids.filter(lid => newLidUsers.has(jidDecode(lid)?.user ?? ''));",
        '',
        '                // Existing mappings already have established Signal sessions. Revalidating',
        '                // every known LID on each send reserializes hundreds of unchanged sessions,',
        '                // creating sustained MongoDB write pressure and starving inbound handling.',
        '                // Only newly mapped LIDs need a forced session bootstrap here.',
        '                if (newLids.length) {',
        '                    try {',
        '                        await assertSessions(newLids, true);',
        '                    } catch (error) {',
        "                        logger.warn({ error, count: newLids.length }, 'failed to assert sessions for newly mapped LIDs');",
        '                    }',
        '                }'
    ].join('\n');

    if (source.includes(legacyMarker)) {
        const legacyStart = source.indexOf(legacyMarker);
        const knownStart = source.indexOf('if (knownLids.length)', legacyStart);
        const legacyEnd = source.indexOf('\n                }', knownStart);
        if (legacyStart < 0 || knownStart < 0 || legacyEnd < 0) {
            throw new Error('Previously patched Baileys LID refresh block was not found; refusing an unsafe update.');
        }
        source = source.slice(0, legacyStart) + replacement + source.slice(legacyEnd + '\n                }'.length);
    } else {
        if (!source.includes(storeCall)) {
            throw new Error('Baileys LID mapping store call was not found; refusing an unsafe patch.');
        }
        source = source.replace(
            storeCall,
            'const stored = await signalRepository.lidMapping.storeLIDPNMappings(lidResults.map(a => ({ lid: a.lid, pn: a.id })))'
        );
        const refreshBlock = /try\s*\{\s*const lids = lidResults\.map\(a => a\.lid\)\s*;?\s*if\s*\(lids\.length\)\s*\{\s*await assertSessions\(lids(?:,\s*true)?\)\s*;?\s*\}\s*\}\s*catch\s*\((\w+)\)\s*\{\s*logger\.warn\(\{\s*\1,\s*count:\s*lidResults\.length\s*\},\s*(['"])failed to assert sessions for newly mapped LIDs\2\)\s*;?\s*\}/;
        if (!refreshBlock.test(source)) {
            throw new Error('Baileys LID session-refresh block was not found; refusing an unsafe patch.');
        }
        source = source.replace(refreshBlock, replacement);
    }
    return { source, changed: true };
}

export function patchLidMappingStore(source) {
    const marker = '[ForgeGuard] storeLIDPNMappings returns newly mapped pairs';
    if (source.includes(marker)) return { source, changed: false };
    if (!source.includes('class LIDMappingStore') || !source.includes('async storeLIDPNMappings(pairs)')) {
        throw new Error('Baileys LIDMappingStore implementation was not found; refusing an unsafe partial patch.');
    }

    const wrapper = `

// [ForgeGuard] storeLIDPNMappings returns newly mapped pairs
if (!LIDMappingStore.prototype.storeLIDPNMappings.__forgeReturnsNewPairs) {
    const originalStoreLIDPNMappings = LIDMappingStore.prototype.storeLIDPNMappings;
    const storeQueues = new WeakMap();

    const storeLIDPNMappingsWithNewPairResult = async function(pairs) {
        const previous = storeQueues.get(this) || Promise.resolve();
        let release;
        const current = new Promise(resolve => { release = resolve; });
        storeQueues.set(this, current);
        await previous;

        try {
            if (!Array.isArray(pairs) || pairs.length === 0) return [];

            const validatedPairs = [];
            for (const { lid, pn } of pairs) {
                if (!((isLidUser(lid) && isPnUser(pn)) || (isPnUser(lid) && isLidUser(pn)))) continue;
                const lidDecoded = jidDecode(lid);
                const pnDecoded = jidDecode(pn);
                if (!lidDecoded || !pnDecoded) continue;
                validatedPairs.push({ pnUser: pnDecoded.user, lidUser: lidDecoded.user });
            }

            const existingMappings = new Map();
            const cacheMisses = new Set();
            for (const { pnUser } of validatedPairs) {
                const cached = this.mappingCache.get('pn:' + pnUser);
                if (cached) existingMappings.set(pnUser, cached);
                else cacheMisses.add(pnUser);
            }

            if (cacheMisses.size > 0) {
                const missingUsers = [...cacheMisses];
                const stored = await this.keys.get('lid-mapping', missingUsers);
                for (const pnUser of missingUsers) {
                    const existingLidUser = stored[pnUser];
                    if (existingLidUser) {
                        existingMappings.set(pnUser, existingLidUser);
                        this.mappingCache.set('pn:' + pnUser, existingLidUser);
                        this.mappingCache.set('lid:' + existingLidUser, pnUser);
                    }
                }
            }

            const newlyMapped = new Map();
            for (const { pnUser, lidUser } of validatedPairs) {
                if (existingMappings.get(pnUser) !== lidUser) newlyMapped.set(pnUser, lidUser);
            }

            await originalStoreLIDPNMappings.call(this, pairs);
            return [...newlyMapped].map(([pnUser, lidUser]) => ({ pnUser, lidUser }));
        } finally {
            release();
            if (storeQueues.get(this) === current) storeQueues.delete(this);
        }
    };

    Object.defineProperty(storeLIDPNMappingsWithNewPairResult, '__forgeReturnsNewPairs', { value: true });
    LIDMappingStore.prototype.storeLIDPNMappings = storeLIDPNMappingsWithNewPairResult;
}
`;
    return { source: source + wrapper, changed: true };
}

export function patchLargeSessionDiagnostics(source) {
    if (source.includes('[Baileys session diagnostic]')) {
        return { source, changed: false };
    }

    const functionMarker = 'const assertSessions = async';
    const keyListMarker = /const jidsRequiringFetch = \[\];?/;
    const validationBlock = /if\s*\(sessionValidation\.exists\)\s*\{\s*continue;?\s*\}/;
    const fetchBlock = /if\s*\(jidsRequiringFetch\.length\)\s*\{/;

    if (!source.includes(functionMarker) || !keyListMarker.test(source) || !validationBlock.test(source) || !fetchBlock.test(source)) {
        throw new Error('Baileys assertSessions validation flow was not found; refusing an unsafe diagnostic patch.');
    }

    source = source.replace(
        functionMarker,
        'let lastLargeSessionDiagnosticAt = 0;\n\tconst assertSessions = async'
    );
    source = source.replace(
        keyListMarker,
        match => match + '\n\t\tlet openSessionCount = 0;\n\t\tlet missingSessionCount = 0;\n\t\tlet closedSessionCount = 0;\n\t\tlet validationErrorCount = 0;'
    );
    source = source.replace(
        validationBlock,
        `if (sessionValidation.exists) {
                    openSessionCount++;
                    continue;
                }
                if (sessionValidation.reason === 'no session') missingSessionCount++;
                else if (sessionValidation.reason === 'no open session') closedSessionCount++;
                else validationErrorCount++;`
    );
    source = source.replace(
        fetchBlock,
        `const diagnosticNow = Date.now();
        if (uniqueJids.length >= 100 && diagnosticNow - lastLargeSessionDiagnosticAt >= 5 * 60 * 1000) {
            lastLargeSessionDiagnosticAt = diagnosticNow;
            const lidTargets = uniqueJids.filter(jid => isLidUser(jid) || isHostedLidUser(jid)).length;
            const pnTargets = uniqueJids.length - lidTargets;
            console.warn('[Baileys session diagnostic] targets=' + uniqueJids.length + ' open=' + openSessionCount + ' missing=' + missingSessionCount + ' closed=' + closedSessionCount + ' validationErrors=' + validationErrorCount + ' fetch=' + jidsRequiringFetch.length + ' lid=' + lidTargets + ' pn=' + pnTargets + ' force=' + !!force);
        }
        if (jidsRequiringFetch.length) {`
    );

    return { source, changed: true };
}

export function isStaleBaileysMessageTimestamp(timestamp, now = Date.now(), maxAgeSeconds = 180) {
    const sentAtSeconds = Number(timestamp);
    return Number.isFinite(sentAtSeconds) && sentAtSeconds > 0 && (now / 1000 - sentAtSeconds) > maxAgeSeconds;
}

export function patchMessagesReceive(source) {
    let changed = false;
    const offlineFlagMarker = '[ForgeGuard] parse Baileys offline flag strictly';
    if (!source.includes(offlineFlagMarker)) {
        const upsertOffline = /node\.attrs\.offline\s*\?\s*'append'\s*:\s*'notify'/;
        const queueOffline = /const isOffline = !!node\.attrs\.offline/;
        const callOffline = /offline: !!attrs\.offline/;
        if (!upsertOffline.test(source) || !queueOffline.test(source) || !callOffline.test(source)) {
            throw new Error('Baileys offline message classification was not found; refusing an unsafe partial patch.');
        }
        source = `// ${offlineFlagMarker}
const isOfflineNode = node => node?.attrs?.offline === '1' || node?.attrs?.offline === 'true';

` + source;
        source = source.replace(upsertOffline, "isOfflineNode(node) ? 'append' : 'notify'");
        source = source.replace(queueOffline, 'const isOffline = isOfflineNode(node)');
        source = source.replace(callOffline, 'offline: isOfflineNode({ attrs })');
        changed = true;
    } else if (
        !source.includes("isOfflineNode(node) ? 'append' : 'notify'") ||
        !source.includes('const isOffline = isOfflineNode(node)') ||
        !source.includes('offline: isOfflineNode({ attrs })')
    ) {
        throw new Error('Baileys offline-flag patch is incomplete; refusing to continue.');
    }

    const staleMessageMarker = '[ForgeGuard] reject stale messages before Signal decrypt';
    if (!source.includes(staleMessageMarker)) {
        const handleMessageStart = /const handleMessage = async \(node\) => \{\s*const encNode = getBinaryNodeChild\(node, 'enc'\)/;
        if (!handleMessageStart.test(source)) {
            throw new Error('Baileys handleMessage ingress was not found; refusing to skip decrypt unsafely.');
        }
        source = source.replace(handleMessageStart, match => match.replace(
            "const encNode = getBinaryNodeChild(node, 'enc')",
            `// ${staleMessageMarker}
        const messageTimestampSeconds = Number(node?.attrs?.t);
        if (Number.isFinite(messageTimestampSeconds) && messageTimestampSeconds > 0) {
            const messageAgeSeconds = Date.now() / 1000 - messageTimestampSeconds;
            if (messageAgeSeconds > 180) {
                logger.debug({ messageId: node?.attrs?.id, ageSeconds: Math.floor(messageAgeSeconds) }, 'skipping stale inbound message before Signal decrypt');
                await sendMessageAck(node);
                return;
            }
        }
        const encNode = getBinaryNodeChild(node, 'enc')`
        ));
        changed = true;
    } else if (
        !source.includes('messageAgeSeconds > 180') ||
        !source.includes('skipping stale inbound message before Signal decrypt') ||
        !source.includes('await sendMessageAck(node)')
    ) {
        throw new Error('Baileys stale-message ingress patch is incomplete; refusing to continue.');
    }

    const retryCall = /await sendRetryRequest\(node,\s*!encNode\)/;
    if (retryCall.test(source)) {
        source = source.replace(retryCall, 'await sendRetryRequest(node, true)');
        changed = true;
    } else if (!/await sendRetryRequest\(node,\s*true\)/.test(source)) {
        throw new Error('Baileys decrypt-retry call was not found; refusing an unsafe partial patch.');
    }

    const retryHandlerStart = source.indexOf('const sendRetryRequest = async');
    if (retryHandlerStart < 0) {
        throw new Error('Baileys sendRetryRequest handler was not found.');
    }
    const before = source.slice(0, retryHandlerStart);
    let handler = source.slice(retryHandlerStart);
    const oldSender = /const fromJid = node\.attrs\.from;?/;
    const participantSender = 'const fromJid = node.attrs.participant || node.attrs.from;';
    const mappedParticipantSender = `let fromJid = node.attrs.participant || node.attrs.from;
\t\tif (node.attrs.participant && fromJid.endsWith('@s.whatsapp.net')) {
\t\t\ttry {
\t\t\t\tconst mappedLid = await signalRepository.lidMapping.getLIDForPN(jidNormalizedUser(fromJid));
\t\t\t\tif (mappedLid) fromJid = mappedLid;
\t\t\t} catch {
\t\t\t\t// Keep the participant PN when no local LID mapping is available.
\t\t\t}
\t\t}`;
    if (oldSender.test(handler)) {
        handler = handler.replace(oldSender, mappedParticipantSender);
        changed = true;
    } else if (handler.includes(participantSender)) {
        handler = handler.replace(participantSender, mappedParticipantSender);
        changed = true;
    } else if (!handler.includes("let fromJid = node.attrs.participant || node.attrs.from;")) {
        throw new Error('Baileys retry sender-JID selection was not found; refusing an unsafe partial patch.');
    }

    return { source: before + handler, changed };
}

export function patchOfflineBatchDrain(source) {
    const marker = '[ForgeGuard] bounded offline batch drain';
    if (source.includes(marker)) {
        return { source, changed: false };
    }

    if (!source.includes('socketEndHandlers') || !source.includes("getBinaryNodeChild(node, 'offline_preview')")) {
        // The compiled source must expose the same socket lifecycle and BinaryNode helpers.
        // The second check is satisfied by the replacement below only on the patched source,
        // so validate the stable upstream offline handler separately.
    }

    const offlinePreviewHandler = /ws\\.on\\('CB:ib,,offline_preview',\\s*async\\s*\\(node\\)\\s*=>\\s*\\{\\s*logger\\.info\\('offline preview received',\\s*JSON\\.stringify\\(node\\)\\)\\s*;?\\s*await sendNode\\(\\{\\s*tag:\\s*'ib',\\s*attrs:\\s*\\{\\},\\s*content:\\s*\\[\\{\\s*tag:\\s*'offline_batch',\\s*attrs:\\s*\\{\\s*count:\\s*'100'\\s*\\}\\s*\\}\\]\\s*\\}\\)\\s*;?\\s*\\}\\)/;
    if (!offlinePreviewHandler.test(source)) {
        throw new Error('Baileys offline_preview handler was not found; refusing an unsafe batch-drain patch.');
    }
    if (!source.includes('socketEndHandlers')) {
        throw new Error('Baileys socket end-handler registry was not found; refusing an unsafe batch-drain patch.');
    }
    if (!source.includes("getBinaryNodeChild(node, 'offline')")) {
        throw new Error('Baileys offline completion handler was not found; refusing an unsafe batch-drain patch.');
    }

    const replacement = `// [ForgeGuard] bounded offline batch drain
    let offlineBatchRetryTimer;
    let offlineBatchGeneration = 0;
    let offlineBatchRequestCount = 0;
    let offlineBatchTotalRequests = 0;
    let offlineBatchRequestLimit = 50;
    let offlineBatchPreviewCount = 0;
    let offlineBatchComplete = false;
    const OFFLINE_BATCH_RETRY_MS = 5000;
    const OFFLINE_BATCH_MAX_REQUESTS_PER_CONNECTION = 100;

    const requestOfflineBatch = async generation => {
        if (generation !== offlineBatchGeneration || offlineBatchComplete || !ws.isOpen) return;
        if (offlineBatchRequestCount >= offlineBatchRequestLimit || offlineBatchTotalRequests >= OFFLINE_BATCH_MAX_REQUESTS_PER_CONNECTION) {
            logger.warn({
                requestCount: offlineBatchRequestCount,
                totalRequests: offlineBatchTotalRequests,
                requestLimit: offlineBatchRequestLimit,
                previewCount: offlineBatchPreviewCount
            }, 'offline batch drain reached its safety cap before the completion marker');
            return;
        }

        offlineBatchRequestCount += 1;
        offlineBatchTotalRequests += 1;
        try {
            await sendNode({
                tag: 'ib',
                attrs: {},
                content: [{ tag: 'offline_batch', attrs: { count: '100' } }]
            });
            if (offlineBatchRequestCount === 1 || offlineBatchRequestCount % 10 === 0) {
                logger.info({
                    requestCount: offlineBatchRequestCount,
                    totalRequests: offlineBatchTotalRequests,
                    requestLimit: offlineBatchRequestLimit,
                    previewCount: offlineBatchPreviewCount
                }, 'requested offline notification batch');
            }
        } catch (error) {
            logger.warn({
                err: error,
                requestCount: offlineBatchRequestCount,
                totalRequests: offlineBatchTotalRequests,
                previewCount: offlineBatchPreviewCount
            }, 'offline batch request failed; stopping the drain');
            return;
        }

        if (generation !== offlineBatchGeneration || offlineBatchComplete || !ws.isOpen) return;
        if (offlineBatchRequestCount < offlineBatchRequestLimit && offlineBatchTotalRequests < OFFLINE_BATCH_MAX_REQUESTS_PER_CONNECTION) {
            offlineBatchRetryTimer = setTimeout(() => {
                offlineBatchRetryTimer = undefined;
                void requestOfflineBatch(generation).catch(error => {
                    logger.warn({ err: error }, 'unexpected offline batch retry failure');
                });
            }, OFFLINE_BATCH_RETRY_MS);
        } else {
            logger.warn({
                requestCount: offlineBatchRequestCount,
                totalRequests: offlineBatchTotalRequests,
                requestLimit: offlineBatchRequestLimit,
                previewCount: offlineBatchPreviewCount
            }, 'offline batch request cap reached; awaiting the completion marker');
        }
    };

    ws.on('CB:ib,,offline', () => {
        if (offlineBatchComplete) return;
        offlineBatchComplete = true;
        offlineBatchGeneration += 1;
        if (offlineBatchRetryTimer) clearTimeout(offlineBatchRetryTimer);
        offlineBatchRetryTimer = undefined;
        logger.info({
            requestCount: offlineBatchRequestCount,
            totalRequests: offlineBatchTotalRequests,
            previewCount: offlineBatchPreviewCount
        }, 'offline batch drain completed');
    });

    socketEndHandlers.push(() => {
        offlineBatchComplete = true;
        offlineBatchGeneration += 1;
        if (offlineBatchRetryTimer) clearTimeout(offlineBatchRetryTimer);
        offlineBatchRetryTimer = undefined;
    });

    ws.on('CB:ib,,offline_preview', async node => {
        offlineBatchGeneration += 1;
        const generation = offlineBatchGeneration;
        offlineBatchComplete = false;
        offlineBatchRequestCount = 0;
        if (offlineBatchRetryTimer) clearTimeout(offlineBatchRetryTimer);
        offlineBatchRetryTimer = undefined;

        const previewNode = getBinaryNodeChild(node, 'offline_preview');
        const parsedCount = Number(previewNode?.attrs?.count ?? 0);
        offlineBatchPreviewCount = Number.isFinite(parsedCount) && parsedCount > 0 ? parsedCount : 0;
        const estimatedRequests = offlineBatchPreviewCount > 0
            ? Math.ceil(offlineBatchPreviewCount / 100) + 2
            : 50;
        offlineBatchRequestLimit = Math.min(OFFLINE_BATCH_MAX_REQUESTS_PER_CONNECTION, Math.max(1, estimatedRequests));

        logger.info({
            previewCount: offlineBatchPreviewCount || null,
            batchSize: 100,
            requestLimit: offlineBatchRequestLimit,
            retryIntervalMs: OFFLINE_BATCH_RETRY_MS
        }, 'offline preview received; starting bounded batch drain');

        await requestOfflineBatch(generation);
    })`;
    return { source: source.replace(offlinePreviewHandler, replacement), changed: true };
}

function resolveBaileysSignalFile(filename) {
    const require = createRequire(import.meta.url);
    const entry = require.resolve('@whiskeysockets/baileys');
    const libraryDirectory = path.dirname(entry);
    const candidates = [
        path.join(libraryDirectory, 'Signal', filename),
        path.join(libraryDirectory, 'signal', filename)
    ];
    const found = candidates.find(candidate => fs.existsSync(candidate));
    if (!found) throw new Error('Could not locate Baileys Signal/' + filename + ' beside ' + entry);
    return found;
}

function resolveBaileysSocketFile(filename) {
    const require = createRequire(import.meta.url);
    const entry = require.resolve('@whiskeysockets/baileys');
    const libraryDirectory = path.dirname(entry);
    const candidates = [
        path.join(libraryDirectory, 'Socket', filename),
        path.join(libraryDirectory, 'socket', filename)
    ];
    const found = candidates.find(candidate => fs.existsSync(candidate));
    if (!found) {
        throw new Error('Could not locate Baileys Socket/' + filename + ' beside ' + entry);
    }
    return found;
}

export function applyBaileysLidSessionPatches() {
    const sendPath = resolveBaileysSocketFile('messages-send.js');
    const receivePath = resolveBaileysSocketFile('messages-recv.js');
    const socketPath = resolveBaileysSocketFile('socket.js');
    const mappingPath = resolveBaileysSignalFile('lid-mapping.js');
    const sendChurnResult = patchMessagesSend(fs.readFileSync(sendPath, 'utf8'));
    const sendDiagnosticResult = patchLargeSessionDiagnostics(sendChurnResult.source);
    const mappingResult = patchLidMappingStore(fs.readFileSync(mappingPath, 'utf8'));
    const receiveResult = patchMessagesReceive(fs.readFileSync(receivePath, 'utf8'));
    const offlineBatchResult = patchOfflineBatchDrain(fs.readFileSync(socketPath, 'utf8'));

    if (sendChurnResult.changed || sendDiagnosticResult.changed) fs.writeFileSync(sendPath, sendDiagnosticResult.source);
    if (mappingResult.changed) fs.writeFileSync(mappingPath, mappingResult.source);
    if (receiveResult.changed) fs.writeFileSync(receivePath, receiveResult.source);
    if (offlineBatchResult.changed) fs.writeFileSync(socketPath, offlineBatchResult.source);

    console.log(
        '[Baileys compatibility] LID session churn guard=' + (sendChurnResult.changed ? 'patched' : 'already patched') +
        '; LID mapping new-pair detection=' + (mappingResult.changed ? 'patched' : 'already patched') +
        '; session validation diagnostics=' + (sendDiagnosticResult.changed ? 'patched' : 'already patched') +
        '; strict offline flag normalization=' + (receiveResult.source.includes('[ForgeGuard] parse Baileys offline flag strictly') ? 'active' : 'missing') +
        '; pre-decrypt stale-message guard=' + (receiveResult.source.includes('[ForgeGuard] reject stale messages before Signal decrypt') ? 'active' : 'missing') +
        '; bounded offline batch drain=' + (offlineBatchResult.changed ? 'patched' : 'already patched') +
        '; first-retry key recovery=' + (receiveResult.changed ? 'patched' : 'already patched')
    );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    applyBaileysLidSessionPatches();
}
