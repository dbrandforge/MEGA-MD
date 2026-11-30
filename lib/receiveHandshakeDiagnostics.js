// Trace the offline-batch handshake without logging WhatsApp payloads or identifiers.
// Baileys captures ws.send with promisify during socket creation, so trace the
// underlying transport socket instead of replacing ws.send after creation.
export function attachReceiveHandshakeDiagnostics(socket, log = () => {}, onProgress = () => {}) {
    const ws = socket?.ws;
    if (!ws || typeof ws.on !== 'function') {
        log('warning', '[WhatsApp Receive Trace] raw WebSocket event emitter unavailable; using connection.update telemetry only.');
        return () => {};
    }

    let previewAt = 0;
    let outboundFrames = 0;
    let inboundFrames = 0;
    const wrappedTransports = new Map();
    const byteLength = value => {
        if (typeof value === 'string') return Buffer.byteLength(value);
        return Number(value?.byteLength ?? value?.length ?? 0) || 0;
    };
    const wrapTransportSend = () => {
        const transport = ws.socket;
        if (!transport || typeof transport.send !== 'function' || wrappedTransports.has(transport)) return;
        const original = transport.send;
        const wrapped = function(data, callback) {
            if (previewAt && Date.now() - previewAt <= 5000 && outboundFrames < 5) {
                outboundFrames += 1;
                log('debug', `[WhatsApp Receive Trace] outbound_frame_after_offline_preview index=${outboundFrames} bytes=${byteLength(data)} elapsed_ms=${Date.now() - previewAt}`);
            }
            return original.call(transport, data, callback);
        };
        transport.send = wrapped;
        wrappedTransports.set(transport, { original, wrapped });
    };

    const onOpen = () => wrapTransportSend();
    const onOfflinePreview = node => {
        previewAt = Date.now();
        outboundFrames = 0;
        inboundFrames = 0;
        const previewNode = Array.isArray(node?.content) ? node.content.find(child => child?.tag === 'offline_preview') : null;
        const rawCount = previewNode?.attrs?.count ?? node?.attrs?.count;
        const previewCount = /^\d+$/.test(String(rawCount ?? '')) ? String(rawCount) : 'unknown';
        log('info', `[WhatsApp Receive Trace] raw_event=offline_preview preview_count=${previewCount}`);
    };
    const onOffline = node => {
        const childCount = Array.isArray(node?.content) ? node.content.length : 0;
        log('info', `[WhatsApp Receive Trace] raw_event=offline child_count=${childCount}`);
    };
    const onMessage = (data, isBinary) => {
        if (!previewAt) return;
        // Every raw inbound WebSocket frame is evidence that the offline
        // handshake is still moving. Notify the watchdog even after the
        // bounded diagnostic sample has stopped logging frames.
        try { onProgress('offline_handshake_frame'); } catch { /* telemetry only */ }
        if (Date.now() - previewAt > 30000 || inboundFrames >= 30) return;
        inboundFrames += 1;
        log('debug', `[WhatsApp Receive Trace] inbound_frame_after_offline_preview index=${inboundFrames} bytes=${byteLength(data)} binary=${Boolean(isBinary)} elapsed_ms=${Date.now() - previewAt}`);
    };

    wrapTransportSend();
    ws.on('open', onOpen);
    if (typeof ws.prependListener === 'function') ws.prependListener('CB:ib,,offline_preview', onOfflinePreview);
    else ws.on('CB:ib,,offline_preview', onOfflinePreview);
    ws.on('CB:ib,,offline', onOffline);
    ws.on('message', onMessage);

    return () => {
        if (typeof ws.off === 'function') {
            ws.off('open', onOpen);
            ws.off('CB:ib,,offline_preview', onOfflinePreview);
            ws.off('CB:ib,,offline', onOffline);
            ws.off('message', onMessage);
        } else if (typeof ws.removeListener === 'function') {
            ws.removeListener('open', onOpen);
            ws.removeListener('CB:ib,,offline_preview', onOfflinePreview);
            ws.removeListener('CB:ib,,offline', onOffline);
            ws.removeListener('message', onMessage);
        }
        for (const [transport, { original, wrapped }] of wrappedTransports) {
            if (transport.send === wrapped) transport.send = original;
        }
        wrappedTransports.clear();
    };
}
