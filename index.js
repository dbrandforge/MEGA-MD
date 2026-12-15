import 'dotenv/config';

import fs, { existsSync, mkdirSync, rmSync } from 'fs';
import path, { dirname } from 'path';
import chalk from 'chalk';
import syntaxerror from 'syntax-error';
import { parsePhoneNumber as PhoneNumber } from 'awesome-phonenumber';
import readline from 'readline';
import QRCode from 'qrcode';
import { fileURLToPath } from 'url';
import { monitorEventLoopDelay } from 'perf_hooks';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import { smsg } from './lib/myfunc.js';
import { rotateGameSessionRuntime } from './lib/gameSessionRuntime.js';
import { compileAll } from './lib/compile.js';
import makeWASocket, { BufferJSON, proto, useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, Browsers, jidDecode, jidNormalizedUser, makeCacheableSignalKeyStore, delay } from '@whiskeysockets/baileys';
import { createWaWebVersionResolver } from './lib/waWebVersion.js';
import NodeCache from 'node-cache';
import pino from 'pino';
import config from './config.js';
import store from './lib/lightweight_store.js';
import SaveCreds from './lib/session.js';
import { restoreSessionFromMongo, backupSessionToMongo, isMongoBackupEnabled, clearMongoSessionBackup, claimSessionBackupLeadership, getAuthStateInventory, getAuthKeyModel, getAuthKeyBackupModel, canWriteAuthState } from './lib/sessionBackup.js';
import { createMongoKeyStore } from './lib/mongoAuthKeys.js';
import { startCpuProbe } from './lib/cpuProbe.js';
import { MEMBER_FEATURES_ENABLED } from './lib/memberFeatures.js';
import { server, PORT } from './lib/server.js';
import { printLog } from './lib/print.js';
import { writeErrorLog } from './lib/logger.js';
import { handleMessages, handleGroupParticipantUpdate, handleStatus, handleCall } from './lib/messageHandler.js';
import commandHandler from './lib/commandHandler.js';
import { shouldProcessMessageUpsert, isMessageTooOld, setMessageProcessingCutoff, markMessageRevoked, isMessageRevoked } from './lib/messageEventPolicy.js';
import { claimInboundMessage } from './lib/durableMessageLedger.js';
import { startSchedulerEngine, trackGroup } from './plugins/schedule.js';
import { FEATURE_GROUPS } from './lib/featureGroups.js';
import { getCachedGroupMetadata } from './lib/isOwner.js';

import { installSignalDiagnosticGuard } from './lib/signalDiagnostics.js';
import { parseGroupSenderKeyRecoveryTargets, resetGroupSenderKeyMemoryBeforeSend } from './lib/groupSenderKeyRecovery.js';
import { createPerChatMessageQueue } from './lib/perChatMessageQueue.js';
import { installNetworkDiagnostics } from './lib/networkDiagnostics.js';
import { runWithMessageScope, invalidateSocketMessageScope } from './lib/messageScopedSocket.js';
import { invalidateTicTacToeGames } from './plugins/tictactoe.js';

// Keep libsignal diagnostics useful without allowing serialized ratchets or key material into logs.
installSignalDiagnosticGuard();
// Attribute outbound TCP/TLS payload bytes by destination without logging payloads or URLs.
installNetworkDiagnostics();
global.__forgeWhatsAppConnected = false;

let staleMessageDropCount = 0;
function recordStaleMessageDrop() {
    staleMessageDropCount += 1;
}
const staleMessageReportTimer = setInterval(() => {
    if (staleMessageDropCount > 0) {
        printLog('warning', `Stale WhatsApp messages dropped in last interval: count=${staleMessageDropCount}`);
        staleMessageDropCount = 0;
    }
}, 60000);
staleMessageReportTimer.unref?.();

let lastQueueBackpressureLogAt = 0;
const incomingMessageQueue = createPerChatMessageQueue({
    maxConcurrentChats: 4,
    maxPendingPerChat: 150,
    maxPendingTotal: 600,
    processMessage: async ({ sock, update, queuedAt }, _chatId, queueContext) => {
        const mek = update.messages?.[0];
        try {
            // A socket-generation change invalidates work queued by the old connection.
            if (!queueContext?.isCurrent()) return;
            // Recheck at execution time: a valid message may become stale while
            // waiting behind other work in the per-chat queue.
            if (isMessageRevoked(mek)) {
                printLog('debug', 'Skipped a message revoked before queued execution.');
                return;
            }
            if (!shouldProcessMessageUpsert(update?.type, mek)) {
                if (isMessageTooOld(mek)) recordStaleMessageDrop();
                return;
            }
            // Claim only after the bounded queue has accepted the message. This
            // avoids permanently consuming an identity when queue backpressure
            // rejects it. The atomic claim still precedes every message handler.
            let claimed = false;
            try {
                claimed = await claimInboundMessage(mek);
            } catch (ledgerError) {
                printLog('error', `[message-ledger] Claim unavailable; queued message rejected fail-closed: ${String(ledgerError?.message || 'unknown error').slice(0, 180)}`);
                return;
            }
            if (!claimed) {
                printLog('warning', '[message-ledger] Duplicate inbound message rejected before handlers.');
                return;
            }
            // The connection may have been invalidated while MongoDB was
            // resolving the claim. Never let old-generation work reach handlers.
            if (!queueContext?.isCurrent()) return;
            const handlerStartedAt = process.hrtime.bigint();
            const queueWaitMs = Math.max(0, Date.now() - (Number.isFinite(queuedAt) ? queuedAt : Date.now()));
            await runWithMessageScope(sock, mek, () => handleMessages(sock, update));
            if (!queueContext?.isCurrent()) return;
            const handlerLatencyMs = Number(process.hrtime.bigint() - handlerStartedAt) / 1e6;
            printLog('info', `Message processed: jid=${mek?.key?.remoteJid || 'unknown'} id=${mek?.key?.id || 'unknown'} queue_wait_ms=${queueWaitMs} handler_ms=${handlerLatencyMs.toFixed(1)}`);
        } catch (err) {
            // Do not send logs/notices for work invalidated by a reconnect.
            if (!queueContext?.isCurrent()) return;
            printLog('error', `Error in handleMessages (jid=${mek?.key?.remoteJid || 'unknown'}): ${String(err?.message || 'Unknown message handler error').slice(0, 300)}`);
            const chatId = mek?.key?.remoteJid;
            if (chatId && !isMessageRevoked(mek) && !isMessageTooOld(mek)) {
                await sock.sendMessage(chatId, {
                    text: '❌ An error occurred while processing your message.',
                    contextInfo: {
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedNewsletterMessageInfo: {
                            newsletterJid: '120363319098372999@newsletter',
                            newsletterName: 'GlobalTechInc',
                            serverMessageId: -1
                        }
                    }
                }).catch(sendError => printLog('error', `Failed to send processing-error notice: ${sendError.message}`));
            }
        }
    },
    onError: (error, item) => {
        printLog('error', `Queued message worker failed: ${String(error?.message || 'Unknown queue error').slice(0, 250)}`);
        const failedMessage = item?.update?.messages?.[0];
        const chatId = failedMessage?.key?.remoteJid;
        if (chatId && item?.sock && !isMessageRevoked(failedMessage) && !isMessageTooOld(failedMessage)) {
            item.sock.sendMessage(chatId, {
                text: '❌ An unexpected processing error occurred. Please retry your message.'
            }).catch(() => {});
        }
    },
});
global.__forgeIncomingQueueStats = incomingMessageQueue.getStats;
store.readFromFile();
// Store snapshots serialize the whole store; on a 0.15 CPU instance every write
// steals event-loop time from message handling, so write far less often.
setInterval(() => store.writeToFile(), config.storeWriteInterval || 120000).unref?.();
const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelay.enable();
let previousCpuUsage = process.cpuUsage();
let previousCpuSampleAt = process.hrtime.bigint();
const runtimeTelemetryTimer = setInterval(() => {
    const now = process.hrtime.bigint();
    const elapsedMs = Number(now - previousCpuSampleAt) / 1e6;
    const cpuDelta = process.cpuUsage(previousCpuUsage);
    const cpuPercent = elapsedMs > 0 ? ((cpuDelta.user + cpuDelta.system) / (elapsedMs * 1000)) * 100 : 0;
    previousCpuUsage = process.cpuUsage();
    previousCpuSampleAt = now;
    const memory = process.memoryUsage();
    const mb = value => (value / 1024 / 1024).toFixed(1);
    const queue = global.__forgeIncomingQueueStats?.() || {};
    printLog('info', 'Runtime pressure: ' + ['process_cpu_one_core_pct=' + cpuPercent.toFixed(1), 'rss_mb=' + mb(memory.rss), 'heap_used_mb=' + mb(memory.heapUsed), 'heap_total_mb=' + mb(memory.heapTotal), 'external_mb=' + mb(memory.external), 'array_buffers_mb=' + mb(memory.arrayBuffers || 0), 'event_loop_p95_ms=' + (eventLoopDelay.percentile(95) / 1e6).toFixed(1), 'event_loop_max_ms=' + (eventLoopDelay.max / 1e6).toFixed(1), 'queue_pending=' + (queue.pending ?? 'unknown'), 'queue_active=' + (queue.active ?? 'unknown'), 'queue_rejected=' + (queue.rejected ?? 'unknown')].join(' '));
    eventLoopDelay.reset();
}, 120000);
runtimeTelemetryTimer.unref?.();

let lastHighMemoryWarningAt = 0;
setInterval(() => {
    const memory = process.memoryUsage();
    const rssMb = memory.rss / 1024 / 1024;
    const heapUsedMb = memory.heapUsed / 1024 / 1024;
    const heapTotalMb = memory.heapTotal / 1024 / 1024;
    const externalMb = memory.external / 1024 / 1024;
    const arrayBuffersMb = memory.arrayBuffers / 1024 / 1024;
    // Emit a breakdown before the container approaches its 512MB limit.
    // This is diagnostic only: never terminate or alter a live WhatsApp session.
    if (rssMb > 320 && Date.now() - lastHighMemoryWarningAt > 60000) {
        lastHighMemoryWarningAt = Date.now();
        const queue = global.__forgeIncomingQueueStats?.() || {};
        const signalCacheEntries = global.__forgeSignalKeyCacheSize?.() ?? 'unknown';
        const chatbotCaches = global.__forgeChatbotCacheStats?.() || {};
        const antiDeleteEntries = global.__forgeAntiDeleteCacheSize?.() ?? 0;
        const groupRosterEntries = global.__forgeGroupRosterCacheSize?.() ?? 0;
        const profileEntries = global.__forgeProfileCacheSize?.() ?? 0;
        printLog('warning', `Memory diagnostics: rss=${rssMb.toFixed(1)}MB heapUsed=${heapUsedMb.toFixed(1)}MB heapTotal=${heapTotalMb.toFixed(1)}MB external=${externalMb.toFixed(1)}MB arrayBuffers=${arrayBuffersMb.toFixed(1)}MB signalKeyCache=${signalCacheEntries} antiDeleteEntries=${antiDeleteEntries} chatbotHistories=${chatbotCaches.histories ?? 0} groupRosters=${groupRosterEntries} profiles=${profileEntries} queueActive=${queue.active ?? 0} queuePending=${queue.pending ?? 0} queueChats=${queue.chats ?? 0}`);
    }
}, 120000);

let shutdownFlushStarted = false;
async function flushPendingStateBeforeShutdown(signal) {
    if (shutdownFlushStarted) return;
    shutdownFlushStarted = true;
    printLog('info', `[shutdown] ${signal} received; flushing pending counters and chatbot group memory`);
    const timeout = setTimeout(() => {
        printLog('warning', '[shutdown] state flush exceeded 8 seconds; exiting to respect platform termination');
        process.exit(1);
    }, 8000);
    const results = await Promise.allSettled([
        typeof store.flushPendingCounters === 'function' ? store.flushPendingCounters() : Promise.resolve(),
        typeof global.__forgeFlushGroupMemory === 'function' ? global.__forgeFlushGroupMemory() : Promise.resolve(),
        // Persist the latest Signal ratchet state so the next instance does not
        // restore stale keys (which causes bad_mac / decrypt_failed after a deploy).
        typeof flushSessionBackupQueue === 'function' ? flushSessionBackupQueue() : Promise.resolve(),
        mongoKeyStore ? mongoKeyStore.flush() : Promise.resolve(),
    ]);
    clearTimeout(timeout);
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) {
        printLog('warning', `[shutdown] ${failures.length} pending-state flush operation(s) failed`);
        process.exit(1);
    }
    printLog('info', '[shutdown] pending counters and group memory flushed');
    process.exit(0);
}
process.once('SIGTERM', () => { flushPendingStateBeforeShutdown('SIGTERM').catch(() => process.exit(1)); });
process.once('SIGINT', () => { flushPendingStateBeforeShutdown('SIGINT').catch(() => process.exit(1)); });

const phoneNumber = config.pairingNumber || config.ownerNumber || "923051391005";
// Auto-create data directory and default files on startup
const DATA_DEFAULTS = {
    'owner.json': [],
    'banned.json': [],
    'premium.json': [],
    'warnings.json': {},
    'notes.json': {},
    'autoAi.json': {},
    'messageCount.json': { isPublic: true, messageCount: {} },
    'userGroupData.json': { users: [], groups: [], antilink: {}, antibadword: {}, warnings: {}, sudo: [], welcome: {}, goodbye: {}, chatbot: {}, autoReaction: false },
    'autoStatus.json': { enabled: false },
    'autoread.json': { enabled: false },
    'autotyping.json': { enabled: false },
    'pmblocker.json': { enabled: false },
    'anticall.json': { enabled: false },
    'stealthMode.json': { enabled: false },
    'autoBio.json': { enabled: false, customBio: null },
    'autoReaction.json': { enabled: false },
    'antidelete.json': { enabled: false },
    'antilink.json': {},
    'antibadword.json': {},
};
fs.mkdirSync('./data', { recursive: true });
for (const [file, def] of Object.entries(DATA_DEFAULTS)) {
    const fp = `./data/${file}`;
    if (!fs.existsSync(fp))
        fs.writeFileSync(fp, JSON.stringify(def, null, 2));
}
global.botname = config.botName || "MEGA-MD";
global.themeemoji = "•";
const pairingCode = !process.argv.includes("--qr-code");
const useMobile = process.argv.includes("--mobile");
let rl = null;
let rlClosed = false;
if (process.stdin.isTTY && !config.pairingNumber) {
    rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    rl.on('close', () => { rlClosed = true; });
}
const question = (text) => {
    if (rl && !rlClosed) {
        return new Promise((resolve) => rl.question(text, resolve));
    }
    else {
        return Promise.resolve(config.ownerNumber || phoneNumber);
    }
};
process.on('exit', () => {
    if (rl && !rlClosed)
        rl.close();
});
process.on('SIGINT', () => {
    if (rl && !rlClosed)
        rl.close();
    process.exit(0);
});
// --- Reconnect/pairing-storm guard -----------------------------------
// startQasimDev() used to be called directly from 5 different places
// (the pairing-retry handler, the connection-close handler's two
// branches, this function's own catch block, and main()) with no
// coordination. Any disconnect - including a transient one that isn't a
// real logout - could fire a brand-new startQasimDev() while the
// previous socket/connection was still alive, creating overlapping
// WhatsApp Web connections on the same device credentials. WhatsApp
// detects that as abuse and force-logs-out (401), which this code then
// "handled" by wiping the session and immediately requesting a new
// pairing code - and because multiple instances could be racing, that
// wipe-and-repair could cascade into a runaway loop generating a new
// pairing code every few seconds.
//
// isConnecting prevents two startQasimDev() calls from running at the
// same time. scheduleReconnect() debounces the close-handler/catch
// retries so a burst of close events only schedules one reconnect, not
// one per event.
let isConnecting = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let activeSocket = null;
let activeSocketCacheCleanup = null;
let authBlocked = false;
async function safeStartQasimDev() {
    if (authBlocked) {
        printLog('warning', 'WhatsApp authentication is blocked pending controlled relink; automatic reconnect paused.');
        return;
    }
    if (activeSocket) {
        printLog('warning', 'A WhatsApp socket already exists; refusing to create a second socket.');
        return;
    }
    if (isConnecting) {
        printLog('warning', 'startQasimDev() already in progress - skipping duplicate call.');
        return;
    }
    isConnecting = true;
    try {
        await startQasimDev();
    }
    finally {
        isConnecting = false;
    }
}
function scheduleReconnect(delayMs, { reason = '' } = {}) {
    if (authBlocked) {
        printLog('warning', `Reconnect suppressed while WhatsApp authentication is blocked${reason ? ` (${reason})` : ''}.`);
        return;
    }
    if (reconnectTimer) {
        printLog('warning', `Reconnect already scheduled - ignoring duplicate request (${reason}).`);
        return;
    }
    const baseDelay = Math.max(5000, Number(delayMs) || 5000);
    const exponentialDelay = Math.min(5 * 60 * 1000, baseDelay * (2 ** Math.min(reconnectAttempts, 6)));
    const effectiveDelay = Math.round(exponentialDelay * (0.8 + Math.random() * 0.4));
    reconnectAttempts = Math.min(reconnectAttempts + 1, 7);
    printLog('connection', `Reconnecting in ${Math.round(effectiveDelay / 1000)} seconds (attempt ${reconnectAttempts}; exponential backoff with jitter)...${reason ? ` (${reason})` : ''}`);
    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null;
        await safeStartQasimDev();
    }, effectiveDelay);
}

// --- Zombie-connection watchdog ---------------------------------------
// Keeping the Render process alive (via an uptime pinger) and having a
// healthy WhatsApp *socket* are two different things. Baileys doesn't
// always emit a 'close' event when the underlying connection goes
// stale/half-open (e.g. a network blip on WhatsApp's side) - the process
// keeps running, nothing crashes, but the bot stops receiving or sending
// messages until something forces a fresh connection. This watchdog
// periodically does a cheap, real round-trip to WhatsApp's servers
// (a presence update) with a timeout; if it fails or times out, it ends
// the current socket, which triggers the normal (now deduped) close
// handler to reconnect automatically - no manual Render restart needed.
let currentSocket = null;
let watchdogTimer = null;
const WATCHDOG_INTERVAL_MS = 3 * 60 * 1000; // probe every 3 minutes
const WATCHDOG_PROBE_TIMEOUT_MS = 15 * 1000; // give the probe 15s to respond
function startWatchdog() {
    if (watchdogTimer)
        return;
    watchdogTimer = setInterval(async () => {
        if (!currentSocket || isConnecting || reconnectTimer)
            return; // nothing to probe, or a (re)connect is already underway
        const probeSocket = currentSocket;
        const probeStartedAt = Date.now();
        let probeTimer = null;
        try {
            // sendPresenceUpdate() only confirms a local socket write; it does not
            // prove WhatsApp answered. A forced privacy IQ waits for a server reply,
            // detecting half-open sockets that silently stop delivering inbound events.
            if (typeof probeSocket.fetchPrivacySettings !== 'function') {
                throw new Error('WhatsApp IQ health probe is unavailable');
            }
            await Promise.race([
                probeSocket.fetchPrivacySettings(true),
                new Promise((_resolve, reject) => {
                    probeTimer = setTimeout(() => reject(new Error('WhatsApp IQ probe timed out')), WATCHDOG_PROBE_TIMEOUT_MS);
                    probeTimer.unref?.();
                }),
            ]);
            if (currentSocket !== probeSocket) return;
            printLog('info', `Watchdog: WhatsApp IQ round-trip succeeded duration_ms=${Date.now() - probeStartedAt} ws_is_open=${Boolean(probeSocket.ws?.isOpen)}`);
        }
        catch (err) {
            if (probeTimer) clearTimeout(probeTimer);
            if (currentSocket !== probeSocket) return;
            printLog('warning', `Watchdog: connection looks dead (${err.message}) - forcing reconnect.`);
            const dead = probeSocket;
            currentSocket = null;
            try {
                dead.end(new Error('watchdog: stale connection'));
            }
            catch (_e) {
                // .end() itself failed (socket already half-dead) - the close
                // handler won't fire in this case, so schedule directly.
                if (activeSocket === dead) activeSocket = null;
                scheduleReconnect(5000, { reason: 'watchdog forced reconnect' });
            }
        } finally {
            if (probeTimer) clearTimeout(probeTimer);
        }
    }, WATCHDOG_INTERVAL_MS);
}
// Watch Baileys' multi-file auth directory so Signal ratchet/key updates are
// persisted promptly instead of waiting for a five-minute polling interval.
let sessionBackupInitialized = false;
let sessionBackupWatcher = null;
let sessionBackupDebounce = null;
let sessionBackupMaxDebounce = null;
const pendingSessionBackupFiles = new Set();
let sessionBackupFullScanPending = false;
// Auth files can change several times during normal group traffic. Coalesce those
// writes into a low-frequency durable snapshot instead of hammering MongoDB.
const SESSION_BACKUP_DEBOUNCE_MS = 45000;
const SESSION_BACKUP_MAX_WAIT_MS = 120000;
function flushSessionBackupQueue() {
    if (sessionBackupDebounce) clearTimeout(sessionBackupDebounce);
    if (sessionBackupMaxDebounce) clearTimeout(sessionBackupMaxDebounce);
    sessionBackupDebounce = null;
    sessionBackupMaxDebounce = null;
    const fullScan = sessionBackupFullScanPending;
    const changedFiles = [...pendingSessionBackupFiles];
    sessionBackupFullScanPending = false;
    pendingSessionBackupFiles.clear();
    if (fullScan || changedFiles.length) {
        return backupSessionToMongo(fullScan ? null : changedFiles).catch(() => { });
    }
    return Promise.resolve();
}
function queueSessionBackup(filename = null) {
    if (filename && typeof filename === 'string' && filename.endsWith('.json')
        && !filename.includes('/') && filename !== '__snapshot_manifest__.json') {
        pendingSessionBackupFiles.add(filename);
    } else {
        sessionBackupFullScanPending = true;
    }
    if (sessionBackupDebounce) clearTimeout(sessionBackupDebounce);
    sessionBackupDebounce = setTimeout(flushSessionBackupQueue, SESSION_BACKUP_DEBOUNCE_MS);
    if (!sessionBackupMaxDebounce) {
        sessionBackupMaxDebounce = setTimeout(flushSessionBackupQueue, SESSION_BACKUP_MAX_WAIT_MS);
    }
}
function startSessionBackupWatcher() {
    if (!isMongoBackupEnabled() || sessionBackupWatcher)
        return;
    try {
        sessionBackupWatcher = fs.watch(ensureSessionDirectory(), (_event, filename) => {
            if (!filename) {
                queueSessionBackup();
                return;
            }
            const changedFile = String(filename);
            if (!changedFile.endsWith('.json') || changedFile.includes('/')) return;
            queueSessionBackup(changedFile);
        });
        sessionBackupWatcher.on('error', error => {
            printLog('warning', `Session auth-state watcher error: ${error.message}`);
            try { sessionBackupWatcher?.close(); } catch {}
            sessionBackupWatcher = null;
            // If the watcher fails, take one verified full snapshot rather than
            // silently losing future authentication-state changes.
            queueSessionBackup();
        });
    } catch (error) {
        printLog('warning', `Could not watch session auth-state directory: ${error.message}`);
        queueSessionBackup();
    }
}
function startSessionBackupLoop() {
    if (!isMongoBackupEnabled()) return;
    startSessionBackupWatcher();
    if (sessionBackupInitialized) return;
    sessionBackupInitialized = true;
    // Exactly one full integrity-checked baseline at startup. All later
    // snapshots are triggered by actual auth-file changes, not a timer.
    backupSessionToMongo().catch(() => { });
}
function ensureSessionDirectory() {
    const sessionPath = path.join(__dirname, 'session');
    if (!existsSync(sessionPath)) {
        mkdirSync(sessionPath, { recursive: true });
    }
    return sessionPath;
}
function hasValidSession() {
    try {
        const credsPath = path.join(__dirname, 'session', 'creds.json');
        if (!existsSync(credsPath))
            return false;
        const fileContent = fs.readFileSync(credsPath, 'utf8');
        if (!fileContent || fileContent.trim().length === 0) {
            printLog('warning', 'creds.json exists but is empty');
            return false;
        }
        try {
            const creds = JSON.parse(fileContent);
            if (!creds.noiseKey || !creds.signedIdentityKey || !creds.signedPreKey) {
                printLog('warning', 'creds.json is missing required fields');
                return false;
            }
            if (creds.registered === false) {
                printLog('warning', 'Session not registered. Clearing for fresh pairing...');
                try {
                    rmSync(path.join(__dirname, 'session'), { recursive: true, force: true });
                }
                catch (_e) { /* ignore */ }
                return false;
            }
            printLog('success', 'Valid and registered session credentials found');
            return true;
        }
        catch (_parseError) {
            printLog('warning', 'creds.json contains invalid JSON');
            return false;
        }
    }
    catch (error) {
        printLog('error', `Error checking session validity: ${error.message}`);
        return false;
    }
}
// Opt-in: keep Signal keys (sessions, sender keys, pre-keys, ...) directly in
// MongoDB instead of thousands of local files plus a hash-and-upload loop.
// creds.json stays on disk and keeps using the existing backup path.
const useMongoAuthKeys = process.env.AUTH_STORE === 'mongo' && isMongoBackupEnabled();
let mongoKeyStore = null;
function getMongoKeyStore() {
    if (!mongoKeyStore) {        mongoKeyStore = createMongoKeyStore({
            getModel: getAuthKeyModel,
            getBackupModel: getAuthKeyBackupModel,
            canWrite: canWriteAuthState,
            BufferJSON,
            proto,
            log: (level, message) => printLog(level, message),
        });
        printLog('info', '[auth-keys] MongoDB key store active (AUTH_STORE=mongo)');
    }
    return mongoKeyStore;
}
let credsBackupTimer = null;
function queueCredsBackupSoon() {
    if (credsBackupTimer) return;
    credsBackupTimer = setTimeout(() => {
        credsBackupTimer = null;
        backupSessionToMongo(['creds.json']).catch(() => { });
    }, 5000);
    credsBackupTimer.unref?.();
}
async function initializeSession() {
    ensureSessionDirectory();
    const sessionValid = hasValidSession();

    // A Mongo-backed key-store deployment has creds.json on disk but keeps
    // Signal session files in MongoDB. When returning to Baileys' normal
    // multi-file store, a valid creds.json alone is NOT a complete session.
    // Detect that one-time migration state and restore the full verified
    // inventory before the file-backed key store is allowed to start.
    if (process.env.PAIRING_MODE !== 'true' && isMongoBackupEnabled() && process.env.FORCE_RELINK !== 'true') {
        const inventory = getAuthStateInventory();
        const fileStoreNeedsRecovery = !useMongoAuthKeys && sessionValid &&
            (inventory.sessions === 0 || inventory.senderKeys === 0);

        if (fileStoreNeedsRecovery) {
            printLog('warning', `[auth-restore] File-backed store requested but local Signal inventory is incomplete (sessions=${inventory.sessions}, senderKeys=${inventory.senderKeys}); validating full MongoDB snapshot before startup.`);
        }

        if (!sessionValid || fileStoreNeedsRecovery) {
            const restored = await restoreSessionFromMongo({
                credsOnly: useMongoAuthKeys,
                requireSignalKeys: !useMongoAuthKeys,
            });
            if (restored && hasValidSession()) {
                const restoredInventory = getAuthStateInventory();
                if (!useMongoAuthKeys &&
                    (restoredInventory.sessions === 0 || restoredInventory.senderKeys === 0)) {
                    authBlocked = true;
                    printLog('error', `[auth-restore] Restored inventory is incomplete (sessions=${restoredInventory.sessions}, senderKeys=${restoredInventory.senderKeys}); refusing to start or request pairing.`);
                    return false;
                }
                printLog('success', `[auth-restore] Verified MongoDB auth state restored (sessions=${restoredInventory.sessions}, senderKeys=${restoredInventory.senderKeys}); no pairing required.`);
                return true;
            }
            if (fileStoreNeedsRecovery || !sessionValid) {
                authBlocked = true;
                printLog('error', '[auth-restore] A complete registered auth state could not be restored from MongoDB; startup is blocked to protect the existing WhatsApp identity.');
                return false;
            }
        }
    }

    if (process.env.PAIRING_MODE === 'true') {
        printLog('warning', '[auth-restore] PAIRING_MODE active; preserved auth snapshot is isolated in its original MongoDB namespace.');
        return false;
    }
    if (process.env.FORCE_RELINK === 'true') {
        printLog('info', '[auth-restore] FORCE_RELINK active; skipping MongoDB restoration and legacy SESSION_ID import for fresh pairing.');
        return false;
    }
    const txt = config.sessionId;
    if (!txt) {
        if (hasValidSession()) {
            printLog('success', 'Existing session found. Using saved credentials');
            return true;
        }
        return false;
    }
    if (hasValidSession()) return true;
    try {
        await SaveCreds(txt);
        await delay(2000);
        if (hasValidSession()) {
            printLog('success', 'Session file verified and valid');
            await delay(1000);
            return true;
        }
        printLog('error', 'Session file not valid after download');
        return false;
    } catch (error) {
        printLog('error', `Error downloading session: ${error.message}`);
        return false;
    }
}
server.listen(PORT, () => {
    printLog('success', `Server listening on port ${PORT}`);
});
const resolveWaWebVersion = createWaWebVersionResolver({
    fetchVersion: fetchLatestWaWebVersion,
    log: (level, message) => printLog(level, message),
    cooldownMs: 60000,
});
async function startQasimDev() {
    try {
        const version = await resolveWaWebVersion();
        ensureSessionDirectory();
        await delay(1000);
        const { state, saveCreds } = await useMultiFileAuthState(`./session`);
        try {
            const inventory = getAuthStateInventory();
            printLog('info', `[AuthState Inventory] total=${inventory.total} creds=${inventory.credentials} sessions=${inventory.sessions} senderKeys=${inventory.senderKeys} preKeys=${inventory.preKeys} appStateKeys=${inventory.appStateKeys} other=${inventory.other}`);
        } catch {
            printLog('warning', '[AuthState Inventory] unavailable; no auth contents were inspected or logged');
        }
        startSessionBackupWatcher();
        // Baileys may emit creds.update rapidly during reconnects. Serialize
        // credential writes so an older asynchronous save cannot finish last.
        let credsSaveQueue = Promise.resolve();
        const _saveCreds = () => {
            credsSaveQueue = credsSaveQueue.catch(error => {
                printLog('warning', `Previous credential save failed; retrying the latest update: ${error.message}`);
            }).then(async () => {
                ensureSessionDirectory();
                await saveCreds();
                // Coalesce credential writes with other auth-file events.
                queueSessionBackup('creds.json');
                // Keep credentials close behind in Mongo key-store mode as well.
                if (useMongoAuthKeys) queueCredsBackupSoon();
            });
            return credsSaveQueue;
        };
        const msgRetryCounterCache = new NodeCache({ stdTTL: 300, checkperiod: 60, useClones: false });
        // Keep the Signal-key cache bounded. The default Baileys cache has a TTL
        // but no size ceiling; large restored auth states can otherwise retain
        // thousands of key objects in a 512 MiB container.
        const signalKeyCache = new Map();
        // Keep the hot group-session working set while bounding memory on Render's 512 MiB plan.
        const SIGNAL_KEY_CACHE_MAX_ENTRIES = 640;
        global.__forgeSignalKeyCacheSize = () => signalKeyCache.size;
        const SIGNAL_KEY_CACHE_TTL_MS = 3 * 60 * 1000;
        const signalKeyCacheStore = {
            async get(key) {
                const entry = signalKeyCache.get(key);
                if (!entry) return undefined;
                if (entry.expiresAt <= Date.now()) {
                    signalKeyCache.delete(key);
                    return undefined;
                }
                // Refresh insertion order for bounded LRU eviction.
                signalKeyCache.delete(key);
                signalKeyCache.set(key, entry);
                return entry.value;
            },
            async set(key, value) {
                signalKeyCache.delete(key);
                signalKeyCache.set(key, { value, expiresAt: Date.now() + SIGNAL_KEY_CACHE_TTL_MS });
                while (signalKeyCache.size > SIGNAL_KEY_CACHE_MAX_ENTRIES) {
                    signalKeyCache.delete(signalKeyCache.keys().next().value);
                }
            },
            async flushAll() {
                signalKeyCache.clear();
            },
        };
        let socketCachesClosed = false;
        const cleanupSocketCaches = () => {
            if (socketCachesClosed) return;
            socketCachesClosed = true;
            signalKeyCacheStore.flushAll().catch(() => {});
            try { msgRetryCounterCache.close?.(); } catch {}
            if (activeSocketCacheCleanup === cleanupSocketCaches) activeSocketCacheCleanup = null;
        };
        activeSocketCacheCleanup = cleanupSocketCaches;
        const signalKeyStore = makeCacheableSignalKeyStore(
            useMongoAuthKeys ? getMongoKeyStore() : state.keys,
            pino({ level: "fatal" }).child({ level: "fatal" }),
            signalKeyCacheStore
        );
        const groupSenderKeyRecoveryTargets = parseGroupSenderKeyRecoveryTargets(process.env.GROUP_SENDER_KEY_REKEY_GROUPS || '');
        const ghostMode = await store.getSetting('global', 'stealthMode');
        const isGhostActive = ghostMode && ghostMode.enabled;
        let metadataSocket = null;
        const QasimDev = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            browser: Browsers.macOS('Chrome'),
            auth: {
                creds: state.creds,
                keys: signalKeyStore,
            },
            // Reuse the same bounded group-metadata cache used by admin,
            // owner and moderation checks. Baileys otherwise performs its own
            // uncached metadata query on group sends, which can stall sends up
            // to defaultQueryTimeoutMs under slow WhatsApp responses.
            cachedGroupMetadata: async (jid) => {
                if (!metadataSocket) return undefined;
                try {
                    return await getCachedGroupMetadata(metadataSocket, jid);
                } catch (error) {
                    printLog('warn', `Cached group metadata unavailable; Baileys will use its normal lookup: ${error.message}`);
                    return undefined;
                }
            },
            markOnlineOnConnect: !isGhostActive,
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,
            getMessage: async (key) => {
                const jid = jidNormalizedUser(key.remoteJid);
                const msg = await store.loadMessage(jid, key.id);
                // Baileys expects undefined when the original message is not in the store.
                return msg?.message;
            },
            msgRetryCounterCache,
            defaultQueryTimeoutMs: 60000,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 10000,
        });
        metadataSocket = QasimDev;
        // Privacy-safe inbound transport diagnostics. Count message stanzas before
        // Baileys decrypts/emits messages.upsert; never log stanza contents or IDs.
        const inboundTransport = {
            rawFrames: 0,
            rawFrameBytes: 0,
            pingFrames: 0,
            pongFrames: 0,
            closeEvents: 0,
            errorEvents: 0,
            lastWsError: 'none',
            messageStanzas: 0,
            notifyUpserts: 0,
            appendUpserts: 0,
            otherUpserts: 0,
            notifyItems: 0,
            lastMessageStanzaAt: 0,
            pendingNotifications: null,
            connectionState: 'unknown',
        };
        // Record attachment capability explicitly: readyState is not part of
        // Baileys' public event-emitter contract and may legitimately be absent.
        const inboundWs = QasimDev.ws;
        const inboundWsDiagnostics = {
            present: Boolean(inboundWs),
            supportsOn: typeof inboundWs?.on === 'function',
            listenerAttached: false,
            attachError: 'none',
        };
        const recordInboundMessageStanza = () => {
            inboundTransport.messageStanzas += 1;
            inboundTransport.lastMessageStanzaAt = Date.now();
        };
        // Count raw frames and WebSocket control traffic without retaining or
        // logging payloads. This separates network ingress from Baileys stanza
        // decoding and messages.upsert delivery.
        const recordRawInboundFrame = (data) => {
            let bytes = 0;
            if (Buffer.isBuffer(data)) bytes = data.length;
            else if (Array.isArray(data)) {
                bytes = data.reduce((total, part) => total + (part?.byteLength || part?.length || 0), 0);
            } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
                bytes = data.byteLength;
            }
            inboundTransport.rawFrames += 1;
            inboundTransport.rawFrameBytes += bytes;
        };
        const recordWsPing = () => { inboundTransport.pingFrames += 1; };
        const recordWsPong = () => { inboundTransport.pongFrames += 1; };
        const recordWsClose = () => { inboundTransport.closeEvents += 1; };
        const recordWsError = (error) => {
            inboundTransport.errorEvents += 1;
            inboundTransport.lastWsError = String(error?.name || 'Error').slice(0, 40);
        };
        // Baileys exposes its WebSocket event emitter as sock.ws. CB:message
        // fires at stanza ingress, before message decryption and event emission.
        try {
            if (inboundWsDiagnostics.supportsOn) {
                inboundWs.on('message', recordRawInboundFrame);
                inboundWs.on('ping', recordWsPing);
                inboundWs.on('pong', recordWsPong);
                inboundWs.on('close', recordWsClose);
                inboundWs.on('error', recordWsError);
                inboundWs.on('CB:message', recordInboundMessageStanza);
                inboundWsDiagnostics.listenerAttached = true;
            }
        } catch (error) {
            inboundWsDiagnostics.attachError = String(error?.name || 'Error').slice(0, 40);
        }
        printLog('info', '[WhatsApp Inbound Transport] listener_setup=' + [
            'ws_present=' + inboundWsDiagnostics.present,
            'ws_supports_on=' + inboundWsDiagnostics.supportsOn,
            'cb_listener_attached=' + inboundWsDiagnostics.listenerAttached,
            'attach_error=' + inboundWsDiagnostics.attachError,
        ].join(' '));
        const inboundTransportTimer = setInterval(() => {
            if (activeSocket !== QasimDev || !global.__forgeWhatsAppConnected) return;
            const now = Date.now();
            const lastMessageAgeSeconds = inboundTransport.lastMessageStanzaAt
                ? Math.round((now - inboundTransport.lastMessageStanzaAt) / 1000)
                : 'never';
            printLog('info', '[WhatsApp Inbound Transport] ' + [
                'window_seconds=60',
                'raw_ws_frames=' + inboundTransport.rawFrames,
                'raw_ws_bytes=' + inboundTransport.rawFrameBytes,
                'ws_ping_frames=' + inboundTransport.pingFrames,
                'ws_pong_frames=' + inboundTransport.pongFrames,
                'ws_close_events=' + inboundTransport.closeEvents,
                'ws_error_events=' + inboundTransport.errorEvents,
                'ws_last_error=' + inboundTransport.lastWsError,
                'ws_is_open=' + (typeof inboundWs?.isOpen === 'boolean' ? inboundWs.isOpen : 'unknown'),
                'ws_is_closed=' + (typeof inboundWs?.isClosed === 'boolean' ? inboundWs.isClosed : 'unknown'),
                'ws_is_closing=' + (typeof inboundWs?.isClosing === 'boolean' ? inboundWs.isClosing : 'unknown'),
                'ws_is_connecting=' + (typeof inboundWs?.isConnecting === 'boolean' ? inboundWs.isConnecting : 'unknown'),
                'ws_message_stanzas=' + inboundTransport.messageStanzas,
                'notify_upserts=' + inboundTransport.notifyUpserts,
                'append_upserts=' + inboundTransport.appendUpserts,
                'other_upserts=' + inboundTransport.otherUpserts,
                'notify_items=' + inboundTransport.notifyItems,
                'last_message_stanza_age_seconds=' + lastMessageAgeSeconds,
                'pending_notifications=' + (inboundTransport.pendingNotifications === null ? 'unknown' : inboundTransport.pendingNotifications),
                'connection_state=' + inboundTransport.connectionState,
                'ws_present=' + inboundWsDiagnostics.present,
                'ws_supports_on=' + inboundWsDiagnostics.supportsOn,
                'cb_listener_attached=' + inboundWsDiagnostics.listenerAttached,
                'cb_listener_count=' + (typeof inboundWs?.listenerCount === 'function' ? inboundWs.listenerCount('CB:message') : 'unavailable'),
            ].join(' '));
            inboundTransport.rawFrames = 0;
            inboundTransport.rawFrameBytes = 0;
            inboundTransport.pingFrames = 0;
            inboundTransport.pongFrames = 0;
            inboundTransport.closeEvents = 0;
            inboundTransport.errorEvents = 0;
            inboundTransport.messageStanzas = 0;
            inboundTransport.notifyUpserts = 0;
            inboundTransport.appendUpserts = 0;
            inboundTransport.otherUpserts = 0;
            inboundTransport.notifyItems = 0;
        }, 60000);
        inboundTransportTimer.unref?.();
        activeSocket = QasimDev;
        global.__forgeSock = QasimDev;
        // Trace outbound message acceptance without logging message bodies or raw chat identifiers.
        // The map correlates Baileys message IDs with later server/delivery status updates.
        const outboundTrace = new Map();
        const originalSendMessage = QasimDev.sendMessage.bind(QasimDev);
        QasimDev.sendMessage = async (jid, ...args) => {
            const destinationType = typeof jid === 'string' && jid.endsWith('@g.us') ? 'group' : 'dm';
            const sendStartedAt = process.hrtime.bigint();
            let recoveryDurationMs = 0;
            let baileysSendDurationMs = 0;
            try {
                const recoveryStartedAt = process.hrtime.bigint();
                const reset = await resetGroupSenderKeyMemoryBeforeSend(jid, signalKeyStore, groupSenderKeyRecoveryTargets);
                recoveryDurationMs = Number(process.hrtime.bigint() - recoveryStartedAt) / 1e6;
                if (reset) {
                    printLog('warning', `[SenderKeyRecovery] refreshed distribution state type=group duration_ms=${recoveryDurationMs.toFixed(1)}`);
                }
                const baileysSendStartedAt = process.hrtime.bigint();
                const result = await originalSendMessage(jid, ...args);
                baileysSendDurationMs = Number(process.hrtime.bigint() - baileysSendStartedAt) / 1e6;
                const sendDurationMs = Number(process.hrtime.bigint() - sendStartedAt) / 1e6;
                const messageId = result?.key?.id;
                if (messageId) {
                    outboundTrace.set(messageId, { destinationType });
                    if (outboundTrace.size > 500) outboundTrace.delete(outboundTrace.keys().next().value);
                    printLog('info', `[Outbound Trace] accepted type=${destinationType} duration_ms=${sendDurationMs.toFixed(1)} recovery_ms=${recoveryDurationMs.toFixed(1)} baileys_ms=${baileysSendDurationMs.toFixed(1)} id=${String(messageId).slice(0, 16)}`);
                } else {
                    printLog('warning', `[Outbound Trace] send returned without message id type=${destinationType} duration_ms=${sendDurationMs.toFixed(1)} recovery_ms=${recoveryDurationMs.toFixed(1)} baileys_ms=${baileysSendDurationMs.toFixed(1)}`);
                }
                return result;
            } catch (error) {
                const sendDurationMs = Number(process.hrtime.bigint() - sendStartedAt) / 1e6;
                printLog('warning', `[Outbound Trace] send failed type=${destinationType} duration_ms=${sendDurationMs.toFixed(1)} recovery_ms=${recoveryDurationMs.toFixed(1)} baileys_ms=${baileysSendDurationMs.toFixed(1)} error=${error?.name || 'Error'}`);
                throw error;
            }
        };
        if (groupSenderKeyRecoveryTargets.size) {
            printLog('warning', `[SenderKeyRecovery] enabled for ${groupSenderKeyRecoveryTargets.size} explicitly configured group(s)`);
        }
        QasimDev.store = store;
        const originalSendPresenceUpdate = QasimDev.sendPresenceUpdate;
        const originalReadMessages = QasimDev.readMessages;
        const originalSendReceipt = QasimDev.sendReceipt;
        QasimDev.sendPresenceUpdate = async function (...args) {
            const ghostMode = await store.getSetting('global', 'stealthMode');
            if (ghostMode && ghostMode.enabled) {
                printLog('info', '👻 Blocked presence update (stealth mode)');
                return;
            }
            return originalSendPresenceUpdate.apply(this, args);
        };
        QasimDev.readMessages = async function (...args) {
            const ghostMode = await store.getSetting('global', 'stealthMode');
            if (ghostMode && ghostMode.enabled)
                return;
            return originalReadMessages.apply(this, args);
        };
        if (originalSendReceipt) {
            QasimDev.sendReceipt = async function (...args) {
                const ghostMode = await store.getSetting('global', 'stealthMode');
                if (ghostMode && ghostMode.enabled)
                    return;
                return originalSendReceipt.apply(this, args);
            };
        }
        const originalQuery = QasimDev.query;
        QasimDev.query = async function (node, ...args) {
            const ghostMode = await store.getSetting('global', 'stealthMode');
            if (ghostMode && ghostMode.enabled) {
                if (node && node.tag === 'receipt')
                    return;
                if (node && node.attrs && (node.attrs.type === 'read' || node.attrs.type === 'read-self'))
                    return;
            }
            const queryStartedAt = process.hrtime.bigint();
            try {
                const result = await originalQuery.apply(this, [node, ...args]);
                const durationMs = Number(process.hrtime.bigint() - queryStartedAt) / 1e6;
                if (durationMs >= 1000) {
                    const tag = String(node?.tag || 'unknown').slice(0, 40);
                    const type = String(node?.attrs?.type || 'none').slice(0, 40);
                    printLog('warning', `[Baileys Query] slow duration_ms=${durationMs.toFixed(1)} tag=${tag} type=${type} outcome=resolved`);
                }
                return result;
            } catch (error) {
                const durationMs = Number(process.hrtime.bigint() - queryStartedAt) / 1e6;
                if (durationMs >= 1000) {
                    const tag = String(node?.tag || 'unknown').slice(0, 40);
                    const type = String(node?.attrs?.type || 'none').slice(0, 40);
                    const code = String(error?.code || error?.output?.statusCode || 'none').slice(0, 40);
                    printLog('warning', `[Baileys Query] slow duration_ms=${durationMs.toFixed(1)} tag=${tag} type=${type} outcome=rejected error=${error?.name || 'Error'} code=${code}`);
                }
                throw error;
            }
        };
        QasimDev.isGhostMode = async () => {
            const ghostMode = await store.getSetting('global', 'stealthMode');
            return ghostMode && ghostMode.enabled;
        };
        QasimDev.ev.on('creds.update', _saveCreds);
        store.bind(QasimDev.ev);
        // Track WhatsApp server/delivery acknowledgements for messages sent by the bot.
        QasimDev.ev.on('messages.update', (updates = []) => {
            for (const item of updates) {
                if (!item?.key?.fromMe) continue;
                const messageId = String(item.key.id || 'unknown');
                const trace = outboundTrace.get(messageId);
                const context = trace ? ` type=${trace.destinationType}` : '';
                const status = item?.update?.status;
                if (status !== undefined) {
                    printLog('info', `[Outbound ACK] status=${status}${context} id=${messageId.slice(0, 16)}`);
                }
                const stubParameters = Array.isArray(item?.update?.messageStubParameters)
                    ? item.update.messageStubParameters.length
                    : 0;
                if (item?.update?.messageStubType !== undefined || stubParameters) {
                    printLog('warning', `[Outbound ACK] stubType=${item.update.messageStubType ?? 'none'} stubParameterCount=${stubParameters}${context} id=${messageId.slice(0, 16)}`);
                }
            }
        });
        QasimDev.ev.on('connection.update', (update = {}) => {
            if (typeof update?.connection === 'string') {
                inboundTransport.connectionState = update.connection;
            }
            if (Object.prototype.hasOwnProperty.call(update, 'receivedPendingNotifications')) {
                inboundTransport.pendingNotifications = Boolean(update.receivedPendingNotifications);
                printLog('info', `[WhatsApp Sync] received_pending_notifications=${inboundTransport.pendingNotifications}`);
            }
            if (update?.connection || update?.lastDisconnect) {
                const state = String(update?.connection || 'unchanged');
                const disconnectError = update?.lastDisconnect?.error;
                const disconnectCode = disconnectError?.output?.statusCode ?? disconnectError?.statusCode ?? 'none';
                const disconnectName = String(disconnectError?.name || 'none').slice(0, 60);
                printLog(state === 'close' ? 'warning' : 'info',
                    `[WhatsApp Connection] state=${state} disconnect_code=${disconnectCode} error=${disconnectName} is_new_login=${Boolean(update?.isNewLogin)} pending_notifications=${Boolean(update?.receivedPendingNotifications)}`);
            }
            const restriction = update?.reachoutTimeLock;
            if (restriction !== undefined) {
                let summary = 'present';
                try {
                    summary = JSON.stringify(restriction).slice(0, 500);
                } catch {}
                printLog('warning', `[WhatsApp Restriction] reachoutTimeLock=${summary}`);
            }
        });
        QasimDev.ev.on('messages.upsert', async (chatUpdate) => {
            const upsertType = String(chatUpdate?.type || 'unknown');
            if (upsertType === 'notify') {
                inboundTransport.notifyUpserts += 1;
                inboundTransport.notifyItems += chatUpdate?.messages?.length || 0;
            } else if (upsertType === 'append') {
                inboundTransport.appendUpserts += 1;
            } else {
                inboundTransport.otherUpserts += 1;
            }
            const debugEvents = process.env.DEBUG_WHATSAPP_EVENTS === 'true';
            if (debugEvents) {
                printLog('info', `WhatsApp messages.upsert: type=${chatUpdate?.type || 'unknown'} count=${chatUpdate?.messages?.length || 0}`);
            }
            // Baileys can deliver multiple messages in one upsert. Process each
            // independently; the old messages[0]-only handler silently dropped
            // every message after the first item in a batch.
            for (const originalMessage of (chatUpdate?.messages || [])) {
                const mek = originalMessage;
                try {
                    if (!mek?.message || !mek?.key)
                        continue;

                    let messageType = Object.keys(mek.message)[0] || 'empty';
                    if (messageType === 'ephemeralMessage') {
                        mek.message = mek.message.ephemeralMessage?.message || mek.message;
                        messageType = Object.keys(mek.message || {})[0] || 'empty';
                    }

                    // Record revocations synchronously at event ingress, after
                    // unwrapping ephemeral envelopes but before queueing any work.
                    if (mek.message?.protocolMessage?.type === 0) {
                        const revokedKey = mek.message.protocolMessage.key;
                        markMessageRevoked(mek.key.remoteJid, revokedKey?.id);
                    }

                    // Reject stale history-sync append records and WhatsApp transport
                    // messages before logging or queueing them. Previously these events
                    // entered the per-chat queue and consumed CPU just to be discarded
                    // later by handleMessages().
                    if (!shouldProcessMessageUpsert(chatUpdate?.type, mek)) {
                        if (isMessageTooOld(mek)) {
                            recordStaleMessageDrop();
                            const rawTimestamp = typeof mek.messageTimestamp?.toNumber === 'function' ? mek.messageTimestamp.toNumber() : Number(mek.messageTimestamp);
                            const ageSeconds = Number.isFinite(rawTimestamp) ? Math.round((Date.now() - (rawTimestamp < 1e12 ? rawTimestamp * 1000 : rawTimestamp)) / 1000) : 'unknown';
                            const jidKind = mek?.key?.remoteJid?.endsWith('@g.us') ? 'group' : 'direct';
                            printLog('warning', `[Inbound guard] dropped stale event type=${chatUpdate?.type || 'unknown'} age_seconds=${ageSeconds} jid_kind=${jidKind} id=${String(mek?.key?.id || 'unknown').slice(0, 16)}`);
                        }
                        continue;
                    }

                    if (debugEvents) {
                        const rawTimestamp = mek?.messageTimestamp && typeof mek.messageTimestamp.toNumber === 'function'
                            ? mek.messageTimestamp.toNumber()
                            : Number(mek?.messageTimestamp);
                        const ageSeconds = Number.isFinite(rawTimestamp) && rawTimestamp > 0
                            ? Math.round(Date.now() / 1000 - rawTimestamp)
                            : 'unknown';
                        const jidKind = mek?.key?.remoteJid?.endsWith('@g.us') ? 'group'
                            : mek?.key?.remoteJid ? 'direct' : 'missing';
                        printLog('info', `WhatsApp upsert item: type=${chatUpdate?.type || 'unknown'} messageType=${messageType} fromMe=${Boolean(mek?.key?.fromMe)} jidKind=${jidKind} ageSeconds=${ageSeconds}`);
                        printLog('info', `Incoming message event: type=${chatUpdate.type || 'unknown'} jid=${mek.key.remoteJid || 'unknown'} id=${mek.key.id || 'unknown'}`);
                    }

                    const singleUpdate = { ...chatUpdate, messages: [mek] };
                    if (mek.key.remoteJid === 'status@broadcast') {
                        // Status updates bypass the message queue, so claim them
                        // here immediately before their dedicated handler.
                        let claimed = false;
                        try {
                            claimed = await claimInboundMessage(mek);
                        } catch (ledgerError) {
                            printLog('error', `[message-ledger] Status claim unavailable; rejected fail-closed: ${String(ledgerError?.message || 'unknown error').slice(0, 180)}`);
                            continue;
                        }
                        if (!claimed) {
                            printLog('warning', '[message-ledger] Duplicate status update rejected.');
                            continue;
                        }
                        await handleStatus(QasimDev, singleUpdate);
                        continue;
                    }
                    // Do not use the legacy QasimDev.public flag to suppress DMs.
                    // DM/group access is enforced centrally by commandMode in
                    // handleMessages; this socket-level filter blocked every
                    // private command when QasimDev.public was unset.
                    if (mek.key.id?.startsWith('BAE5') && mek.key.id.length === 16)
                        continue;
                    // Preserve Baileys retry counters. Queue each chat independently:
                    // FIFO ordering is retained within a chat while unrelated chats
                    // can progress concurrently under a bounded global worker limit.
                    const accepted = incomingMessageQueue.enqueue(mek.key.remoteJid, {
                        sock: QasimDev,
                        update: singleUpdate,
                        queuedAt: Date.now()
                    });
                    if (!accepted && Date.now() - lastQueueBackpressureLogAt >= 5000) {
                        lastQueueBackpressureLogAt = Date.now();
                        printLog('warning', `Inbound message rejected by queue backpressure: jid=${mek.key.remoteJid} id=${mek.key.id || 'unknown'} stats=${JSON.stringify(incomingMessageQueue.getStats())}`);
                    }
                }
                catch (err) {
                    printLog('error', `Error processing individual messages.upsert item: ${err?.message || 'Unknown processing error'}`);
                }
            }
        });
        QasimDev.decodeJid = (jid) => {
            if (!jid)
                return jid;
            if (/:\d+@/gi.test(jid)) {
                const decode = jidDecode(jid) || {};
                return decode.user && decode.server && `${decode.user }@${ decode.server}` || jid;
            }
            else
                return jid;
        };
        QasimDev.ev.on('contacts.update', (update) => {
            for (const contact of update) {
                const id = QasimDev.decodeJid(contact.id);
                if (store && store.contacts)
                    store.contacts[id] = { id, name: contact.notify };
            }
        });
        QasimDev.getName = (jid, withoutContact = false) => {
            const id = QasimDev.decodeJid(jid);            withoutContact = QasimDev.withoutContact || withoutContact;
            let v;
            if (id.endsWith("@g.us"))
                return new Promise(async (resolve) => {
                    v = store.contacts[id] || {};
                    if (!(v.name || v.subject))
                        v = QasimDev.groupMetadata(id) || {};
                    resolve(v.name || v.subject || PhoneNumber(`+${ id.replace('@s.whatsapp.net', '')}`).number?.international);
                });
            else
                v = id === '0@s.whatsapp.net' ? {
                    id,
                    name: 'WhatsApp'
                } : id === QasimDev.decodeJid(QasimDev.user.id) ?
                    QasimDev.user :
                    (store.contacts[id] || {});
            return (withoutContact ? '' : v.name) || v.subject || v.verifiedName || PhoneNumber(`+${ jid.replace('@s.whatsapp.net', '')}`).number?.international;
        };
        QasimDev.public = true;
        QasimDev.serializeM = (m) => smsg(QasimDev, m, store);
        const isRegistered = state.creds?.registered === true;
        if (pairingCode && !isRegistered && process.env.EXTERNAL_SESSION_ONLY !== 'true') {
            if (useMobile)
                throw new Error('Cannot use pairing code with mobile api');
            let phoneNumberInput;
            if (config.pairingNumber) {
                phoneNumberInput = config.pairingNumber;
            }
            else if (process.env.PAIRING_NUMBER) {
                phoneNumberInput = process.env.PAIRING_NUMBER;
            }
            else if (rl && !rlClosed) {
                phoneNumberInput = await question(chalk.bgBlack(chalk.greenBright(`Please type your WhatsApp number 😍\nFormat: 923001234567 (without + or spaces) : `)));
            }
            else {
                phoneNumberInput = phoneNumber;
                printLog('info', `Using default phone number: ${phoneNumberInput}`);
            }
            phoneNumberInput = phoneNumberInput.replace(/[^0-9]/g, '');
            const pn = PhoneNumber(`+${ phoneNumberInput}`);
            if (!pn.valid) {
                printLog('error', 'Invalid phone number format');
                if (rl && !rlClosed)
                    rl.close();
                process.exit(1);
            }
            const doPairing = async (num, attempt = 1) => {
                try {
                    let code = await QasimDev.requestPairingCode(num);
                    code = code?.match(/.{1,4}/g)?.join("-") || code;
                    console.log(chalk.black(chalk.bgGreen(`Your Pairing Code : `)), chalk.black(chalk.white(code)));
                    printLog('success', `Pairing code generated: ${code}`);
                    if (rl && !rlClosed) {
                        rl.close();
                        rl = null;
                    }
                }
                catch (error) {
                    if (attempt < 3) {
                        scheduleReconnect(3000, { reason: 'pairing code request failed' });
                    }
                    else {
                        printLog('error', 'All 3 pairing attempts failed. Please restart manually.');
                    }
                }
            };
            setTimeout(() => doPairing(phoneNumberInput), 3000);
        }
        else if (isRegistered) {
            if (rl && !rlClosed) {
                rl.close();
                rl = null;
            }
        }
        else {
            printLog('warning', 'Waiting for connection to establish...');
            if (rl && !rlClosed) {
                rl.close();
                rl = null;
            }
        }
        QasimDev.ev.on('connection.update', async (s) => {
            const { connection, lastDisconnect, qr } = s;
            if (qr) {
                if (!pairingCode) {
                    try {
                        console.log(await QRCode.toString(qr, { type: 'terminal', small: true }));
                    }
                    catch (_e) {
                        console.log('QR:', qr);
                    }
                }
            }
            if (connection === "open") {
                if (activeSocket !== QasimDev) {
                    printLog('warning', 'Ignoring open event from a non-active WhatsApp socket.');
                    return;
                }
                reconnectAttempts = 0;
                const messageCutoff = setMessageProcessingCutoff();
                printLog('info', `Inbound message cutoff established at ${new Date(messageCutoff).toISOString()}; pre-connection messages will be ignored.`);
                printLog('success', 'Bot connected successfully!');
                global.__forgeWhatsAppConnected = true;
                currentSocket = QasimDev;
                authBlocked = false;
                startWatchdog();
                startSessionBackupLoop();
                // Start background schedulers on every successful WhatsApp connection.
                // Group automation must not depend on someone running .schedule manually.
                for (const groupId of FEATURE_GROUPS) trackGroup(groupId);
                startSchedulerEngine(QasimDev);
                // Rebuild safe game continuations after reconnect. Resume handlers
                // issue fresh prompts and re-arm timers; they never replay old inbound
                // messages or execute overdue timeout actions from the offline period.
                try {
                    const { resumePersistedGameSessions } = await import('./lib/gameRecovery.js');
                    await resumePersistedGameSessions(QasimDev, FEATURE_GROUPS, (level, text) => printLog(level, text));
                } catch (error) {
                    printLog('error', `[game-recovery] Could not restore persisted game sessions: ${error.message}`);
                }
                try {
                    const welcomeModule = await import('./plugins/sincity-welcome.js');
                    if (typeof welcomeModule.restoreWelcomeJobs === 'function') await welcomeModule.restoreWelcomeJobs(QasimDev);
                } catch (error) {
                    printLog('error', `Failed to restore pending welcome jobs: ${error.message}`);
                }
                try {
                    const setbioModule = await import('./plugins/setbio.js');
                    const startAutoBio = setbioModule.startAutoBio || setbioModule.default?.startAutoBio;
                    if (typeof startAutoBio === 'function')
                        startAutoBio(QasimDev);
                }
                catch (e) {
                    printLog('error', `Failed to start auto bio: ${e.message}`);
                }
                const ghostMode = await store.getSetting('global', 'stealthMode');
                if (ghostMode && ghostMode.enabled) {
                    printLog('info', '👻 STEALTH MODE ACTIVE');
                }
                printLog('success', `Connected to => ${ JSON.stringify(QasimDev.user, null, 2)}`);
                try {
                    const botNumber = `${QasimDev.user.id.split(':')[0] }@s.whatsapp.net`;
                    const ghostStatus = (ghostMode && ghostMode.enabled) ? '\n👻 Stealth Mode: ACTIVE' : '';
                    await QasimDev.sendMessage(botNumber, {
                        text: `🤖 Bot Connected Successfully!\n\n⏰ Time: ${new Date().toLocaleString()}\n✅ Status: Online and Ready!${ghostStatus}\n\n✅Make sure to join below channel`,
                        contextInfo: {
                            forwardingScore: 1,
                            isForwarded: true,
                            forwardedNewsletterMessageInfo: {
                                newsletterJid: '120363319098372999@newsletter',
                                newsletterName: 'GlobalTechInc',
                                serverMessageId: -1
                            }
                        }
                    });
                }
                catch (error) {
                    printLog('error', `Failed to send connection message: ${error.message}`);
                }
                await delay(1999);
                printLog('info', `[ ${config.botName || 'MEGA-MD'} ]`);
                // The authenticated WhatsApp identity is authoritative. Keep the
                // runtime owner number aligned with the active bot account rather
                // than a stale owner.json / environment fallback.
                const connectedNumber = String(QasimDev.user?.id || '')
                    .split('@')[0]
                    .split(':')[0]
                    .replace(/\D/g, '');
                if (connectedNumber) config.ownerNumber = connectedNumber;
                printLog('info', `WA NUMBER  : ${connectedNumber || config.ownerNumber || ''}`);
                printLog('success', `Bot Connected Successfully!`);
                printLog('info', `Plugins   : ${commandHandler.commands.size}`);
                printLog('info', `Prefixes   : ${config.prefixes.join(', ')}`);
                printLog('store', `Backend    : ${store.getStats().backend}`);
                console.log();
            }
            if (connection === 'close') {
                clearInterval(inboundTransportTimer);
                QasimDev.ws?.off?.('message', recordRawInboundFrame);
                QasimDev.ws?.off?.('ping', recordWsPing);
                QasimDev.ws?.off?.('pong', recordWsPong);
                QasimDev.ws?.off?.('close', recordWsClose);
                QasimDev.ws?.off?.('error', recordWsError);
                QasimDev.ws?.off?.('CB:message', recordInboundMessageStanza);
                // Fence delayed timers/continuations before rotating the socket runtime.
                // Any callback still holding this socket must not reply after disconnect.
                invalidateSocketMessageScope(QasimDev);
                // Dispose per-socket caches even when this is a late close event.
                cleanupSocketCaches();
                // Ignore late close events from sockets that have already been superseded.
                if (activeSocket !== QasimDev) {
                    printLog('warning', 'Ignoring close event from a non-active WhatsApp socket.');
                    return;
                }
                // Rotate the game runtime before reconnecting. Old timers keep their
                // previous runtime ID and cannot mutate sessions after this point;
                // explicit recovery on the next open claims saved progress safely.
                const gameRuntime = rotateGameSessionRuntime('whatsapp-disconnect');
                printLog('warning', `[game-recovery] Runtime rotated; old game callbacks fenced (${gameRuntime.reason}).`);
                const invalidatedTicTacToe = invalidateTicTacToeGames();
                printLog('warning', `Invalidated stale TicTacToe sessions after socket close: count=${invalidatedTicTacToe}; other active games remain resumable`);
                const invalidated = incomingMessageQueue.invalidateAll();
                printLog('warning', `Invalidated queued WhatsApp work: generation=${invalidated.generation} discarded=${invalidated.discarded}`);
                activeSocket = null;
                if (global.__forgeSock === QasimDev) global.__forgeSock = null;
                global.__forgeWhatsAppConnected = false;
                if (currentSocket === QasimDev)
                    currentSocket = null;
                const statusCode = lastDisconnect?.error?.output?.statusCode;
                if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                    // A 401 is an authentication rejection, not permission to erase
                    // local credentials. Preserve the full auth state for diagnosis
                    // and require an intentional, operator-controlled relink.
                    authBlocked = true;
                    if (reconnectTimer) {
                        clearTimeout(reconnectTimer);
                        reconnectTimer = null;
                    }
                    printLog('error', `WhatsApp authentication rejected (status ${statusCode}). Session files preserved; automatic reconnect paused pending controlled relink.`);
                    return;
                }
                // A 405 means WhatsApp rejected the advertised client revision.
                // Back off before refreshing the live revision; never erase auth state.
                const versionRejected = Number(statusCode) === 405;
                if (versionRejected) {
                    printLog('warning', '[WhatsApp Version] Server rejected the advertised client revision (405); refreshing after a controlled backoff. Auth state remains untouched.');
                }
                scheduleReconnect(versionRejected ? 60000 : 5000, { reason: versionRejected ? 'WhatsApp client revision rejected (405)' : `connection closed (status ${statusCode ?? 'unknown'})` });
            }
        });
        QasimDev.ev.on('call', async (calls) => {
            await handleCall(QasimDev, calls);
        });
        QasimDev.ev.on('group-participants.update', async (update) => {
            printLog('info', `WhatsApp group participant event: action=${update?.action || 'unknown'} count=${update?.participants?.length || 0} actorPresent=${Boolean(update?.author || update?.actor || update?.by)}`);
            await handleGroupParticipantUpdate(QasimDev, update);
        });
        QasimDev.ev.on('groups.update', async (updates) => {
            try {
                const { handleGroupSettingUpdate } = await import('./plugins/grouplock.js');
                await handleGroupSettingUpdate(QasimDev, updates);
            } catch (error) {
                printLog('error', `Group setting update handler failed: ${error.message}`);
            }
        });
        QasimDev.ev.on('status.update', async (status) => {
            await handleStatus(QasimDev, status);
        });
        QasimDev.ev.on('messages.reaction', async (reaction) => {
            await handleStatus(QasimDev, reaction);
        });
        return QasimDev;
    }
    catch (error) {
        try { activeSocketCacheCleanup?.(); } catch {}
        if (activeSocket) {
            try { activeSocket.end(new Error('socket setup failed')); } catch {}
            if (global.__forgeSock === activeSocket) global.__forgeSock = null;
            activeSocket = null;
        }
        printLog('error', `Error in startQasimDev: ${error.message}`);
        if (rl && !rlClosed) {
            rl.close();
            rl = null;
        }
        scheduleReconnect(5000, { wipeSession: false, reason: `startQasimDev error: ${error.message}` });
    }
}
async function main() {
    if (process.env.CPU_PROBE === '1') startCpuProbe({ log: (message) => printLog('info', message) });
    await compileAll();
    await commandHandler.loadCommands();
    printLog('info', 'Starting MEGA MD BOT...');
    // Non-destructive, one-shot pairing boot. The existing auth snapshot is
    // retained in its original MongoDB collections; the new session writes to
    // a separately namespaced collection selected by AUTH_BACKUP_NAMESPACE.
    if (process.env.PAIRING_MODE === 'true') {
        const namespace = process.env.AUTH_BACKUP_NAMESPACE || '';
        const pairingNumber = String(process.env.PAIRING_NUMBER || config.pairingNumber || '').replace(/\D/g, '');
        if (process.env.FORCE_RELINK === 'true') {
            printLog('error', 'PAIRING_MODE and FORCE_RELINK cannot be used together; refusing unsafe startup.');
            process.exit(1);
            return;
        }
        if (!/^[a-z0-9-]{1,32}$/.test(namespace) || !pairingNumber) {
            printLog('error', 'PAIRING_MODE requires a valid AUTH_BACKUP_NAMESPACE and PAIRING_NUMBER; no auth state was changed.');
            process.exit(1);
            return;
        }
        const currentSessionPath = path.join(__dirname, 'session');
        // A true relink must not leave any previous local auth files available
        // for a later startup. Remove the active session directory and archives
        // created by older non-destructive pairing attempts. MongoDB backups are
        // deliberately retained in their old namespace and are not restored.
        try {
            rmSync(currentSessionPath, { recursive: true, force: true });
            let removedArchives = 0;
            for (const entry of fs.readdirSync(__dirname, { withFileTypes: true })) {
                if (!entry.isDirectory() || !entry.name.startsWith('session-preserved-')) continue;
                rmSync(path.join(__dirname, entry.name), { recursive: true, force: true });
                removedArchives++;
            }
            mkdirSync(currentSessionPath, { recursive: true });
            printLog('success', `Fresh relink cleanup complete: active local session cleared; removed ${removedArchives} preserved session archive(s); new session directory created.`);
        } catch (error) {
            printLog('error', `Fresh relink cleanup failed; refusing to start pairing: ${error.message}`);
            process.exit(1);
            return;
        }
        printLog('warning', `Fresh pairing mode enabled; old MongoDB auth backups remain isolated in their original namespace; new namespace is ${namespace}.`);
    }
    // Establish a single writer before touching or restoring any auth state.
    // Newer Render processes supersede older ones through a MongoDB lease.
    if (isMongoBackupEnabled()) {
        const leadershipAcquired = await claimSessionBackupLeadership();
        if (!leadershipAcquired) {
            printLog('error', 'Session-backup leadership unavailable; refusing to connect with potentially stale credentials.');
            process.exit(1);
            return;
        }
    }
    // One-shot escape hatch: set FORCE_RELINK=true in the environment to
    // wipe the local session AND the MongoDB backup before pairing, so a
    // deliberate fresh relink isn't immediately undone by restoring the
    // old (possibly Signal-session-desynced) state back. Remove the env
    // var again after the new pairing succeeds, or every future boot will
    // keep wiping and re-pairing.
    if (process.env.FORCE_RELINK === 'true') {
        printLog('warning', 'FORCE_RELINK=true - wiping local session and MongoDB backup for a fresh pairing...');
        try {
            rmSync('./session', { recursive: true, force: true });
        }
        catch (_e) { /* ignore */ }
        if (isMongoBackupEnabled()) {
            const cleared = await clearMongoSessionBackup();
            if (!cleared) {
                printLog('error', 'Fresh relink aborted because the MongoDB session backup could not be cleared safely.');
                process.exit(1);
                return;
            }
        }
    }
    await initializeSession();
    if (authBlocked) {
        printLog('error', 'WhatsApp startup aborted: authentication recovery was not verified; no socket or pairing flow was started.');
        process.exit(1);
        return;
    }
    await delay(3000);
    safeStartQasimDev().catch((error) => {
        printLog('error', `Fatal error: ${error.message}`);
        if (rl && !rlClosed)
            rl.close();
        process.exit(1);
    });
}
main();
// IMPORTANT: Never run periodic cleanup inside ./session.
// Baileys stores Signal pre-keys, per-contact sessions and sender keys here.
// Deleting these files while connected corrupts message decryption (Bad MAC).
// Session files are lifecycle-managed exclusively by Baileys and sessionBackup.js.
// Temp folder setup
const customTemp = path.join(process.cwd(), 'temp');
if (!fs.existsSync(customTemp))
    fs.mkdirSync(customTemp, { recursive: true });
process.env.TMPDIR = customTemp;
process.env.TEMP = customTemp;
process.env.TMP = customTemp;
// Temp folder cleanup
setInterval(() => {
    fs.readdir(customTemp, (err, files) => {
        if (err)
            return;
        for (const file of files) {
            const filePath = path.join(customTemp, file);
            fs.stat(filePath, (err, stats) => {
                if (!err && Date.now() - stats.mtimeMs > 3 * 60 * 60 * 1000) {
                    fs.unlink(filePath, () => { });
                }
            });
        }
    });
}, 1 * 60 * 60 * 1000);
// Syntax check dist files
const folders = [
    path.join(__dirname, './lib'),
    path.join(__dirname, './plugins')
];
folders.forEach(folder => {
    if (!fs.existsSync(folder))
        return;
    fs.readdirSync(folder)
        .filter(file => file.endsWith('.js'))
        .forEach(file => {
        const filePath = path.join(folder, file);
        try {
            const code = fs.readFileSync(filePath, 'utf-8');
            const err = syntaxerror(code, file, {
                sourceType: 'module',
                allowAwaitOutsideFunction: true
            });
            if (err) {
                console.error(chalk.red(`❌ Syntax error in ${filePath}:\n${err}`));
            }
        }
        catch (e) {
            console.error(chalk.yellow(`⚠️ Cannot read file ${filePath}:\n${e}`));
        }
    });
});
// Error handlers
process.on('uncaughtException', (err) => {
    printLog('error', `Uncaught Exception (${err?.name || 'Error'}). Details omitted from logs.`);
    // Avoid logging full error objects/stacks: protocol-library errors may contain key material.
    writeErrorLog({
        type: 'uncaughtException',
        errorType: err?.name || 'Error',
        timestamp: new Date().toISOString()
    });
});
process.on('unhandledRejection', (err) => {
    printLog('error', `Unhandled Rejection (${err?.name || (typeof err)}). Details omitted from logs.`);
    // Avoid logging full error objects/stacks: protocol-library errors may contain key material.
    writeErrorLog({
        type: 'unhandledRejection',
        errorType: err?.name || (typeof err),
        timestamp: new Date().toISOString()
    });
});
server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
        printLog('error', `Address localhost:${PORT} in use`);
        writeErrorLog({
            type: 'serverError',
            error: `Address localhost:${PORT} in use`,
            timestamp: new Date().toISOString()
        });
        server.close();
    }
    else {
        printLog('error', `Server error: ${error.message}`);
        writeErrorLog({
            type: 'serverError',
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
});