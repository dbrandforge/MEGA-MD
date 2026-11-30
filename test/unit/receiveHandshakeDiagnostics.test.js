import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'events';
import { attachReceiveHandshakeDiagnostics } from '../../lib/receiveHandshakeDiagnostics.js';

describe('receive handshake diagnostics', () => {
    it('records offline_preview and offline event names without inspecting payloads', () => {
        const ws = new EventEmitter();
        const log = vi.fn();
        attachReceiveHandshakeDiagnostics({ ws }, log);
        ws.emit('CB:ib,,offline_preview', { secret: 'must-not-be-logged' });
        ws.emit('CB:ib,,offline', { secret: 'must-not-be-logged' });
        expect(log).toHaveBeenCalledTimes(2);
        expect(log.mock.calls.map(([level, message]) => [level, message])).toEqual([
            ['info', '[WhatsApp Receive Trace] raw_event=offline_preview'],
            ['info', '[WhatsApp Receive Trace] raw_event=offline'],
        ]);
        expect(JSON.stringify(log.mock.calls)).not.toContain('must-not-be-logged');
    });

    it('fails safely when the socket has no raw event emitter', () => {
        const log = vi.fn();
        expect(() => attachReceiveHandshakeDiagnostics({}, log)).not.toThrow();
        expect(log).toHaveBeenCalledWith('warning', expect.stringContaining('unavailable'));
    });
});
