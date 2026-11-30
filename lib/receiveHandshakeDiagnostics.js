// Observe Baileys' raw offline-handshake nodes without logging node payloads or identifiers.
// These events distinguish an open transport from completion of WhatsApp's
// pending-notification synchronization phase.
export function attachReceiveHandshakeDiagnostics(socket, log = () => {}) {
    const ws = socket?.ws;
    if (!ws || typeof ws.on !== 'function') {
        log('warning', '[WhatsApp Receive Trace] raw WebSocket event emitter unavailable; using connection.update telemetry only.');
        return () => {};
    }

    const listeners = [
        ['CB:ib,,offline_preview', 'offline_preview'],
        ['CB:ib,,offline', 'offline'],
    ];
    for (const [eventName, label] of listeners) {
        ws.on(eventName, () => {
            log('info', `[WhatsApp Receive Trace] raw_event=${label}`);
        });
    }

    return () => {
        for (const [eventName, _label] of listeners) {
            if (typeof ws.off === 'function') ws.off(eventName);
            else if (typeof ws.removeAllListeners === 'function') ws.removeAllListeners(eventName);
        }
    };
}
