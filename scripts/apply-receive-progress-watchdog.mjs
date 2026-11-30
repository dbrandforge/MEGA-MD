#!/usr/bin/env node
/**
 * Applies the progress-aware receive pending-notifications watchdog wiring to index.js.
 * Run from repo root: node scripts/apply-receive-progress-watchdog.mjs
 * Safe to re-run: skips if already applied.
 */
import fs from 'fs';

const path = new URL('../index.js', import.meta.url);
let text = fs.readFileSync(path, 'utf8');

if (text.includes('createReceivePendingNotificationsWatchdog')) {
  console.log('index.js already wired for progress-aware receive watchdog.');
  process.exit(0);
}

const oldImp = "import { attachReceiveHandshakeDiagnostics } from './lib/receiveHandshakeDiagnostics.js';";
const newImp = `import { attachReceiveHandshakeDiagnostics } from './lib/receiveHandshakeDiagnostics.js';
import { createReceivePendingNotificationsWatchdog } from './lib/receivePendingNotificationsWatchdog.js';`;
if (!text.includes(oldImp)) {
  console.error('Import anchor not found; aborting.');
  process.exit(1);
}
text = text.replace(oldImp, newImp);

const attachOld = "        const detachReceiveHandshakeDiagnostics = attachReceiveHandshakeDiagnostics(QasimDev, (level, message) => printLog(level, message));";
const attachNew = `        const receiveProgressBridge = { note: (_reason) => {} };
        const detachReceiveHandshakeDiagnostics = attachReceiveHandshakeDiagnostics(QasimDev, (level, message) => {
            printLog(level, message);
            if (typeof message === 'string' && (message.includes('raw_event=offline') || message.includes('inbound_frame_after_offline_preview') || message.includes('outbound_frame_after_offline_preview'))) {
                receiveProgressBridge.note('offline_handshake_frame');
            }
        });`;
if (!text.includes(attachOld)) {
  console.error('attachReceiveHandshakeDiagnostics anchor not found; aborting.');
  process.exit(1);
}
text = text.replace(attachOld, attachNew);

const startMarker = '        // A socket can report "open" while WhatsApp has not completed delivery of';
const endMarker = '            pendingNotificationsTimer.unref?.();\n        };';
const start = text.indexOf(startMarker);
const end = text.indexOf(endMarker);
if (start < 0 || end < 0) {
  console.error('Pending-notifications block markers not found; aborting.');
  process.exit(1);
}
const endPos = end + endMarker.length;

const replacement = `        // A socket can report "open" while WhatsApp has not completed delivery of
        // its pending notification queue. In that state sends may work but inbound
        // messages/receipts remain silent. Require the Baileys delivery marker.
        // Progress-aware watchdog: do not force reconnect while offline drain /
        // inbound frames are still progressing (fixed 8-minute timers caused
        // reconnect storms on large offline queues).
        let pendingNotificationsDelivered = false;
        const forceDeafSocketRecovery = (reasonLabel) => {
            if (activeSocket !== QasimDev || currentSocket !== QasimDev || pendingNotificationsDelivered) return;
            if (receiveStallRecoveryCount >= 2) {
                printLog('error', \`[WhatsApp Receive Health] pending notifications still not delivered after two recovery attempts; recycling deaf socket with extended reconnect cooldown (\${reasonLabel}).\`);
                try {
                    QasimDev.end(new Error('watchdog: inbound notification delivery stalled after bounded recovery'));
                } catch (error) {
                    if (activeSocket === QasimDev) {
                        cleanupSocketCaches();
                        activeSocket = null;
                        if (currentSocket === QasimDev) currentSocket = null;
                        if (global.__forgeSock === QasimDev) global.__forgeSock = null;
                        global.__forgeWhatsAppConnected = false;
                        scheduleReconnect(60000, { reason: 'receive handshake stalled after bounded recovery' });
                    }
                    printLog('warning', \`[WhatsApp Receive Health] forced socket recycle failed: \${error?.message || 'unknown error'}\`);
                }
                return;
            }
            receiveStallRecoveryCount++;
            printLog('error', \`[WhatsApp Receive Health] socket open but receivedPendingNotifications still missing (\${reasonLabel}); forcing reconnect attempt=\${receiveStallRecoveryCount}/2.\`);
            try {
                QasimDev.end(new Error('watchdog: inbound notification delivery stalled'));
            } catch (error) {
                if (activeSocket === QasimDev) {
                    cleanupSocketCaches();
                    activeSocket = null;
                    if (currentSocket === QasimDev) currentSocket = null;
                    if (global.__forgeSock === QasimDev) global.__forgeSock = null;
                    global.__forgeWhatsAppConnected = false;
                    scheduleReconnect(5000, { reason: 'inbound notification delivery stalled' });
                }
                printLog('warning', \`[WhatsApp Receive Health] socket close request failed: \${error?.message || 'unknown error'}\`);
            }
        };
        const pendingNotificationsWatchdog = createReceivePendingNotificationsWatchdog({
            inactivityMs: 4 * 60 * 1000,
            absoluteMaxMs: 20 * 60 * 1000,
            log: (level, message) => printLog(level, message),
            onStall: ({ reason, progressCount, elapsedMs }) => {
                forceDeafSocketRecovery(\`stall=\${reason} progress=\${progressCount} elapsed_ms=\${elapsedMs}\`);
            },
        });
        const clearPendingNotificationsTimer = () => {
            pendingNotificationsWatchdog.dispose();
        };
        const armPendingNotificationsWatchdog = () => {
            if (pendingNotificationsDelivered) return;
            pendingNotificationsWatchdog.arm();
        };
        const noteReceiveProgress = (reason) => {
            if (!pendingNotificationsDelivered) pendingNotificationsWatchdog.markProgress(reason);
        };
        receiveProgressBridge.note = noteReceiveProgress;`;

text = text.slice(0, start) + replacement + text.slice(endPos);

const oldConn = `            if (update?.receivedPendingNotifications === true) {
                pendingNotificationsDelivered = true;
                receiveStallRecoveryCount = 0;
                clearPendingNotificationsTimer();
                printLog('success', '[WhatsApp Receive Health] pending notification queue delivered; inbound stream is ready.');
            }
            if (update?.connection === 'open' && !pendingNotificationsDelivered) {
                printLog('warning', '[WhatsApp Receive Health] socket opened; waiting for pending-notification delivery marker.');
                armPendingNotificationsWatchdog();
            }`;
const newConn = `            if (update?.receivedPendingNotifications === true) {
                pendingNotificationsDelivered = true;
                receiveStallRecoveryCount = 0;
                pendingNotificationsWatchdog.markDelivered();
            }
            if (update?.connection === 'open' && !pendingNotificationsDelivered) {
                armPendingNotificationsWatchdog();
            }`;
if (!text.includes(oldConn)) {
  console.error('connection.update handler block not found; aborting.');
  process.exit(1);
}
text = text.replace(oldConn, newConn);

const oldUpsert = `        QasimDev.ev.on('messages.upsert', async (chatUpdate) => {
            inboundUpsertEvents++;
            inboundUpsertItems += Array.isArray(chatUpdate?.messages) ? chatUpdate.messages.length : 0;`;
const newUpsert = `        QasimDev.ev.on('messages.upsert', async (chatUpdate) => {
            inboundUpsertEvents++;
            inboundUpsertItems += Array.isArray(chatUpdate?.messages) ? chatUpdate.messages.length : 0;
            // Offline drain / backlog traffic is progress — keep the receive watchdog alive.
            noteReceiveProgress(\`messages.upsert:\${chatUpdate?.type || 'unknown'}\`);`;
if (!text.includes(oldUpsert)) {
  console.error('messages.upsert handler block not found; aborting.');
  process.exit(1);
}
text = text.replace(oldUpsert, newUpsert);

fs.writeFileSync(path, text);
console.log('Applied progress-aware receive watchdog wiring to index.js');
