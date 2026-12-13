import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { createOutboundAckTracker } from '../../lib/outboundDelivery.js';

describe('WhatsApp outbound acknowledgement tracking', () => {
    it('resolves only after the recipient device acknowledges delivery', async () => {
        const events = new EventEmitter();
        const tracker = createOutboundAckTracker(events);
        const pending = tracker.waitFor('media-message', 2000);
        events.emit('messages.update', [{ key: { id: 'media-message', fromMe: true }, update: { status: 2 } }]);
        events.emit('messages.update', [{ key: { id: 'media-message', fromMe: true }, update: { status: 3 } }]);
        await expect(pending).resolves.toBe(3);
        tracker.close();
        expect(events.listenerCount('messages.update')).toBe(0);
    });

    it('remembers a delivery acknowledgement that arrives before waitFor is called', async () => {
        const events = new EventEmitter();
        const tracker = createOutboundAckTracker(events);
        events.emit('messages.update', [{ key: { id: 'media-message', fromMe: true }, update: { status: 3 } }]);
        await expect(tracker.waitFor('media-message', 2000)).resolves.toBe(3);
        tracker.close();
    });

    it('returns null when WhatsApp reports server acceptance but not device delivery', async () => {
        const events = new EventEmitter();
        const tracker = createOutboundAckTracker(events);
        events.emit('messages.update', [{ key: { id: 'media-message', fromMe: true }, update: { status: 2 } }]);
        await expect(tracker.waitFor('media-message', 1000)).resolves.toBeNull();
        tracker.close();
    });

    it('returns null when WhatsApp never acknowledges the send', async () => {
        const events = new EventEmitter();
        const tracker = createOutboundAckTracker(events);
        await expect(tracker.waitFor('missing-ack', 1000)).resolves.toBeNull();
        tracker.close();
    });
});

    it('ignores acknowledgements for messages sent by other participants', async () => {
        const events = new EventEmitter();
        const tracker = createOutboundAckTracker(events);
        events.emit('messages.update', [{ key: { id: 'other-message', fromMe: false }, update: { status: 3 } }]);
        await expect(tracker.waitFor('other-message', 1000)).resolves.toBeNull();
        tracker.close();
    });
