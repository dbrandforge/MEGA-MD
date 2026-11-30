// Trace the offline-batch handshake without logging WhatsApp payloads or identifiers.
// The raw event names distinguish a received preview from completion of the offline queue.
export function attachReceiveHandshakeDiagnostics(socket, log = () => {}) {
    const ws = socket?.ws;
    if (!ws || typeof ws.on !== 'function') {
        log('warning', '[WhatsApp Receive Trace] raw WebSocket event emitter unavailable; using connection.update telemetry only.');
        return () => {};
    }

    let previewAt = 0;
    let outboundFrames = 0;
    let inboundFrames = 0;
    const byteLength = value => {
        if (typeof value === 'string') return Buffer.byteLength(value);
        return Number(value?.byteLength ?? value?.length ?? 0) || 0;
    };

    const onOfflinePreview = () => {
        previewAt = Date.now();
        outboundFrames = 0;
        inboundFrames = 0;
        log('info', '[WhatsApp Receive Trace] raw_event=offline_preview');
    };
    const onOffline = () => log('info', '[WhatsApp Receive Trace] raw_event=offline');
    const onMessage = (data, isBinary) => {
        if (!previewAt || Date.now() - previewAt > 30000 || inboundFrames >= 10) return;
        inboundFrames += 1;
        log('debug', `[WhatsApp Receive Trace] inbound_frame_after_offline_preview index=${inboundFrames} bytes=${byteLength(data)} binary=${Boolean(isBinary)} elapsed_ms=${Date.now() - previewAt}`);
    };

    if (typeof ws.prependListener === 'function') ws.prependListener('CB:ib,,offline_preview', onOfflinePreview);
    else ws.on('CB:ib,,offline_preview', onOfflinePreview);
    ws.on('CB:ib,,offline', onOffline);
    ws.on('message', onMessage);

    const originalSend = typeof ws.send === 'function' ? ws.send : null;
    let wrappedSend = null;
    if (originalSend) {
        wrappedSend = function(data, callback) {
            if (previewAt && Date.now() - previewAt <= 5000 && outboundFrames < 3) {
                outboundFrames += 1;
                log('debug', `[WhatsApp Receive Trace] outbound_frame_after_offline_preview index=${outboundFrames} bytes=${byteLength(data)} elapsed_ms=${Date.now() - previewAt}`);
            }
            return originalSend.call(ws, data, callback);
        };
        ws.send = wrappedSend;
    }

    return () => {
        if (typeof ws.off === 'function') {
            ws.off('CB:ib,,offline_preview', onOfflinePreview);
            ws.off('CB:ib,,offline', onOffline);
            ws.off('message', onMessage);
        } else if (typeof ws.removeListener === 'function') {
            ws.removeListener('CB:ib,,offline_preview', onOfflinePreview);
            ws.removeListener('CB:ib,,offline', onOffline);
            ws.removeListener('message', onMessage);
        }
        if (originalSend && ws.send === wrappedSend) ws.send = originalSend;
    };
}
