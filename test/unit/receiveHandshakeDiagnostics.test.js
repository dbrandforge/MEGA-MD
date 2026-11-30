import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'events';
import { attachReceiveHandshakeDiagnostics } from '../../lib/receiveHandshakeDiagnostics.js';

function createSocket(transport) {
    const ws = new EventEmitter();
    ws.socket = transport;
    ws.send = function(data, callback) { return this.socket.send(data, callback); };
    return ws;
}

describe('receive handshake diagnostics', () => {
    it('traces the captured Baileys send function through the underlying transport without payloads', () => {
        const transportSend = vi.fn(() => true);
        const transport = { send: transportSend };
        const ws = createSocket(transport);
        const capturedSend = ws.send;
        const log = vi.fn();
        attachReceiveHandshakeDiagnostics({ ws }, log);
        ws.emit('CB:ib,,offline_preview', { content: [{ tag: 'offline_preview', attrs: { count: '100' } }] });
        capturedSend.call(ws, Buffer.from('offline-batch-frame'));
        ws.emit('message', Buffer.from('server-frame'), true);
        ws.emit('CB:ib,,offline', { content: [] });

        const messages = log.mock.calls.map(([, message]) => message);
        expect(messages).toContain('[WhatsApp Receive Trace] raw_event=offline_preview preview_count=100');
        expect(messages).toContain('[WhatsApp Receive Trace] raw_event=offline child_count=0');
        expect(messages.some(message => message.includes('outbound_frame_after_offline_preview') && message.includes('bytes=19'))).toBe(true);
        expect(messages.some(message => message.includes('inbound_frame_after_offline_preview') && message.includes('bytes=12'))).toBe(true);
        expect(JSON.stringify(log.mock.calls)).not.toContain('offline-batch-frame');
        expect(JSON.stringify(log.mock.calls)).not.toContain('server-frame');
        expect(transportSend).toHaveBeenCalledTimes(1);
    });


    it('continues reporting raw inbound progress after the 30-frame diagnostic sample is capped', () => {
        const ws = createSocket({ send: vi.fn(() => true) });
        const log = vi.fn();
        const onProgress = vi.fn();
        attachReceiveHandshakeDiagnostics({ ws }, log, onProgress);
        ws.emit('CB:ib,,offline_preview', { content: [{ tag: 'offline_preview', attrs: { count: '9000' } }] });
        for (let i = 0; i < 45; i++) ws.emit('message', Buffer.from('frame'), true);

        expect(onProgress).toHaveBeenCalledTimes(45);
        expect(log.mock.calls.filter(([, message]) => message.includes('inbound_frame_after_offline_preview'))).toHaveLength(30);
    });

    it('wraps the transport when it becomes available on open', () => {
        const ws = createSocket(null);
        const capturedSend = ws.send;
        const log = vi.fn();
        const detach = attachReceiveHandshakeDiagnostics({ ws }, log);
        const transport = { send: vi.fn(() => true) };
        ws.socket = transport;
        ws.emit('open');
        ws.emit('CB:ib,,offline_preview', { content: [{ tag: 'offline_preview', attrs: { count: '0' } }] });
        capturedSend.call(ws, Buffer.from('ack'));
        expect(log.mock.calls.some(([, message]) => message.includes('outbound_frame_after_offline_preview'))).toBe(true);
        detach();
    });

    it('fails safely when the socket has no raw event emitter', () => {
        const log = vi.fn();
        expect(() => attachReceiveHandshakeDiagnostics({}, log)).not.toThrow();
        expect(log).toHaveBeenCalledWith('warning', expect.stringContaining('unavailable'));
    });

    it('removes only its own listeners and restores the original transport send method', () => {
        const transport = { send: vi.fn(() => true) };
        const ws = createSocket(transport);
        const other = vi.fn();
        const originalSend = transport.send;
        ws.on('CB:ib,,offline_preview', other);
        const detach = attachReceiveHandshakeDiagnostics({ ws }, vi.fn());
        expect(transport.send).not.toBe(originalSend);
        detach();
        expect(transport.send).toBe(originalSend);
        ws.emit('CB:ib,,offline_preview');
        expect(other).toHaveBeenCalledTimes(1);
    });
});
