import { describe, expect, it } from 'vitest';
import { resolveGameIdentity } from '../../lib/gameIdentity.js';

describe('game identity resolution', () => {
    it('maps a participant LID to the participant phone JID', async () => {
        const sock = {
            groupMetadata: async () => ({
                participants: [{ id: '2348012345678@s.whatsapp.net', lid: '123456789012345@lid', phoneNumber: '2348012345678@s.whatsapp.net' }]
            })
        };
        await expect(resolveGameIdentity(sock, '120363000000000000@g.us', '123456789012345@lid'))
            .resolves.toBe('2348012345678@s.whatsapp.net');
    });

    it('leaves an identity unchanged when group metadata cannot resolve it', async () => {
        const sock = { groupMetadata: async () => ({ participants: [] }) };
        await expect(resolveGameIdentity(sock, '120363000000000000@g.us', '2348012345678@s.whatsapp.net'))
            .resolves.toBe('2348012345678@s.whatsapp.net');
    });

    it('does not attempt group metadata for direct chats', async () => {
        const sock = { groupMetadata: async () => { throw new Error('must not be called'); } };
        await expect(resolveGameIdentity(sock, '2348012345678@s.whatsapp.net', '2348012345678@s.whatsapp.net'))
            .resolves.toBe('2348012345678@s.whatsapp.net');
    });
});
