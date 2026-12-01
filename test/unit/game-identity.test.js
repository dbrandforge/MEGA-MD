import { describe, expect, it, vi } from 'vitest';
import { resolveGameIdentity } from '../../lib/gameIdentity.js';

describe('board-game WhatsApp identity resolution', () => {
  it('maps a LID participant to the canonical phone JID using cached group metadata', async () => {
    const sock = {
      groupMetadata: vi.fn(async () => ({
        participants: [{
          id: '2348000000000@s.whatsapp.net',
          phoneNumber: '2348000000000@s.whatsapp.net',
          lid: '987654321@lid'
        }]
      }))
    };
    const resolved = await resolveGameIdentity(sock, 'identity-test-1@g.us', '987654321@lid');
    expect(resolved).toBe('2348000000000@s.whatsapp.net');
    expect(sock.groupMetadata).toHaveBeenCalledTimes(1);
  });

  it('does not fetch metadata for phone JIDs or direct messages', async () => {
    const sock = { groupMetadata: vi.fn() };
    expect(await resolveGameIdentity(sock, 'identity-test-2@g.us', '2348000000000@s.whatsapp.net'))
      .toBe('2348000000000@s.whatsapp.net');
    expect(await resolveGameIdentity(sock, '2348000000000@s.whatsapp.net', '987654321@lid'))
      .toBe('987654321@lid');
    expect(sock.groupMetadata).not.toHaveBeenCalled();
  });

  it('falls back to the original identity if group metadata cannot be read', async () => {
    const sock = { groupMetadata: vi.fn(async () => { throw new Error('temporary metadata failure'); }) };
    expect(await resolveGameIdentity(sock, 'identity-test-3@g.us', '987654321@lid'))
      .toBe('987654321@lid');
  });
});
