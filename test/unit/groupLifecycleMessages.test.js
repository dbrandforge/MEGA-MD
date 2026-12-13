import { describe, expect, it } from 'vitest';
import {
  goodnightMessages,
  goodmorningMessages,
  memberLeftMessages,
  memberRemovedMessages,
  memberBotKickMessages,
  memberDepartureMessages,
  pickRotatingMessage,
  classifyDeparture
} from '../../data/groupLifecycleMessages.js';

describe('Sin City lifecycle message banks', () => {
  it('provides rotating goodnight and morning greetings with variety', () => {
    expect(goodnightMessages.length).toBeGreaterThanOrEqual(8);
    expect(goodmorningMessages.length).toBeGreaterThanOrEqual(8);
    expect(pickRotatingMessage(goodnightMessages, 0, () => 0).index).not.toBe(0);
  });

  it('has separate self-leave and admin-removal message banks', () => {
    expect(memberLeftMessages.length).toBeGreaterThanOrEqual(20);
    expect(new Set(memberLeftMessages).size).toBe(memberLeftMessages.length);
    expect(memberLeftMessages.some(message => /don commot|has left|don waka/i.test(message))).toBe(true);
    expect(memberRemovedMessages.some(message => /hear word|red card|escorted out/i.test(message))).toBe(true);
    expect(memberLeftMessages.every(message => message.includes('{name}'))).toBe(true);
    expect(memberRemovedMessages.every(message => message.includes('{name}'))).toBe(true);
  });

  it('keeps bot-initiated kick banter separate from manual admin removals', () => {
    expect(memberBotKickMessages.length).toBeGreaterThanOrEqual(5);
    expect(memberBotKickMessages.every(message => message.includes('{name}'))).toBe(true);
    expect(memberBotKickMessages).not.toEqual(memberRemovedMessages);
  });

  it('distinguishes a voluntary leave from an admin or bot removal', () => {
    const participant = '2348012345678@s.whatsapp.net';
    expect(classifyDeparture({ author: participant }, participant)).toBe('left');
    expect(classifyDeparture({ author: '2348099999999@s.whatsapp.net' }, participant)).toBe('removed');
    expect(classifyDeparture({}, participant)).toBe('unknown');
  });

  it('matches device-qualified JIDs and explicit PN/LID aliases', () => {
    expect(classifyDeparture(
      { author: '2348012345678:12@s.whatsapp.net' },
      '2348012345678@lid',
      { actorAliases: ['2348012345678@lid'] }
    )).toBe('left');
  });

  it('provides neutral departure wording when WhatsApp omits the actor', () => {
    expect(classifyDeparture({}, '2348012345678@lid')).toBe('unknown');
    expect(memberDepartureMessages.length).toBeGreaterThan(0);
    expect(memberDepartureMessages.every(message => message.includes('{name}'))).toBe(true);
  });

  it('does not repeat the immediately previous selection when alternatives exist', () => {
    const previous = pickRotatingMessage(memberLeftMessages, -1, () => 0).index;
    const next = pickRotatingMessage(memberLeftMessages, previous, () => 0).index;
    expect(next).not.toBe(previous);
  });
});
