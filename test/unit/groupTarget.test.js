import { describe, expect, it } from 'vitest';
import { extractGroupTargetJids, extractPhoneNumbers, normalizePhoneNumberToken } from '../../lib/groupTarget.js';

const GROUP = '120363000000000001@g.us';

describe('group administration phone targets', () => {
  it('normalizes international and Nigerian national phone formats', () => {
    expect(normalizePhoneNumberToken('+234 801-234-5678')).toBe('2348012345678');
    expect(normalizePhoneNumberToken('08012345678')).toBe('2348012345678');
    expect(normalizePhoneNumberToken('8012345678')).toBe('2348012345678');
    expect(normalizePhoneNumberToken('15m')).toBeNull();
    expect(normalizePhoneNumberToken('30')).toBeNull();
  });

  it('extracts multiple phone numbers without interpreting durations as targets', () => {
    expect(extractPhoneNumbers(['2348012345678', '15m', '08012345678', '2348098765432']))
      .toEqual(['2348012345678', '2348098765432']);
  });

  it('resolves a typed phone number to a WhatsApp PN JID', () => {
    const message = { key: { remoteJid: GROUP }, message: { conversation: '.kick 08012345678' } };
    expect(extractGroupTargetJids(message, ['08012345678'])).toBe('2348012345678@s.whatsapp.net');
  });

  it('keeps actual mentions ahead of typed phone arguments', () => {
    const target = '2348098765432@s.whatsapp.net';
    const message = {
      key: { remoteJid: GROUP },
      message: { extendedTextMessage: { contextInfo: { mentionedJid: [target] } } }
    };
    expect(extractGroupTargetJids(message, ['2348012345678'])).toBe(target);
  });

  it('supports several targets for multi-member moderation commands', () => {
    const message = { key: { remoteJid: GROUP }, message: {} };
    expect(extractGroupTargetJids(message, ['2348012345678', '08098765432'], { multiple: true }))
      .toEqual(['2348012345678@s.whatsapp.net', '2348098765432@s.whatsapp.net']);
  });
});
