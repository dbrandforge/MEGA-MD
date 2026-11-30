import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'events';
import { attachReceiveHandshakeDiagnostics } from '../../lib/receiveHandshakeDiagnostics.js';

describe('receive handshake diagnostics', () => {
    it('traces the offline preview, outbound acknowledgement frame, inbound frames and offline marker without payloads', () => {
        const ws = new EventEmitter();
        ws.send = vi.fn(() => true);
        const log = vi.fn();
        attachReceiveHandshakeDiagnostics({ ws }, log);
        ws.emit('CB:ib,,offline_preview', { secret: 'must-not-be-logged' });
        ws.send(Buffer.from('offline-batch-frame'));
        ws.emit('message', Buffer.from('server-frame'), true);
        ws.emit('CB:ib,,offline', { secret: 'must-not-be-logged' });

        const messages = log.mock.calls.map(([, message]) => message);
        expect(messages).toContain('[WhatsApp Receive Trace] raw_event=offline_preview');
        expect(messages).toContain('[WhatsApp Receive Trace] raw_event=offline');
        expect(messages.some(message => message.includes('outbound_frame_after_offline_preview') && message.includes('bytes=19'))).toBe(true);
        expect(messages.some(message => message.includes('inbound_frame_after_offline_preview') && message.includes('bytes=12'))).toBe(true);
        expect(JSON.stringify(log.mock.calls)).not.toContain('must-not-be-logged');
    });

    it('fails safely when the socket has no raw event emitter', () => {
        const log = vi.fn();
        expect(() => attachReceiveHandshakeDiagnostics({}, log)).not.toThrow();
        expect(log).toHaveBeenCalledWith('warning', expect.stringContaining('unavailable'));
    });

    it('removes only its own listeners and restores the original send method', () => {
        const ws = new EventEmitter();
        const other = vi.fn();
        const originalSend = vi.fn(() => true);
        ws.send = originalSend;
        ws.on('CB:ib,,offline_preview', other);
        const detach = attachReceiveHandshakeDiagnostics({ ws }, vi.fn());
        expect(ws.send).not.toBe(originalSend);
        detach();
        expect(ws.send).toBe(originalSend);
        ws.emit('CB:ib,,offline_preview');
        expect(other).toHaveBeenCalledTimes(1);
    });
});
