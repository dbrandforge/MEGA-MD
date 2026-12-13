import { describe, expect, it } from 'vitest';
import { hasActiveGroupFollowup, hasContextualFollowupIntent, isExplicitlyAddressedInGroup, isBotNameTrigger, jidMatchesAnyBotIdentity, stripBotNameTrigger } from '../../lib/chatbotAccess.js';

describe('Forge Guard group chatbot follow-up access', () => {
  const now = 1_800_000_000_000;
  const recentHistory = [
    { name: 'Member', text: 'What is branding?', at: now - 60_000 },
    { name: 'Forge Bot', text: 'Branding is...', at: now - 30_000 }
  ];

  it('recognizes a leading bot or BOTA vocative without matching ordinary prose', () => {
    expect(isBotNameTrigger('BOTA')).toBe(true);
    expect(isBotNameTrigger('bot, explain this')).toBe(true);
    expect(isBotNameTrigger('I like this bot')).toBe(false);
  });

  it('removes the bot vocative before passing the question to Gemini', () => {
    expect(stripBotNameTrigger('BOTA what is photosynthesis?')).toBe('what is photosynthesis?');
    expect(stripBotNameTrigger('BOT, how far?')).toBe('how far?');
    expect(stripBotNameTrigger('BOTA')).toBe('hello');
    expect(stripBotNameTrigger('What is branding?')).toBe('What is branding?');
  });

  it('recognizes the agreed Forge Guard names without matching ordinary uses of generic words', () => {
    for (const text of ['Forge, explain this', 'Forge Guard abeg', 'Forge abeg', 'FG help me', 'Guard, listen', 'The Bot please check', 'My Bot explain', 'Our Bot', 'Bot Guy', 'Oga Bot', 'Hey Forge', 'Hi Guard Bot']) {
      expect(isBotNameTrigger(text)).toBe(true);
    }
    for (const text of ['I bought a robot', 'that guy is funny', 'my guy how far', 'Forge is a company', 'bot is offline', 'I use AI daily', 'this is a botany book', 'we need an assistant']) {
      expect(isBotNameTrigger(text)).toBe(false);
    }
    expect(isBotNameTrigger('My guy, please check this')).toBe(true);
  });

  it('strips Forge Guard aliases before AI processing', () => {
    expect(stripBotNameTrigger('Forge Guard abeg explain this')).toBe('explain this');
    expect(stripBotNameTrigger('Forge abeg explain this')).toBe('explain this');
    expect(stripBotNameTrigger('FG, check the group')).toBe('check the group');
    expect(stripBotNameTrigger('Oga Bot please help')).toBe('help');
    expect(stripBotNameTrigger('My guy, please check this')).toBe('please check this');
  });

  it('matches bot reply and mention identities across PN/LID aliases', async () => {
    const sock = {
      signalRepository: {
        lidMapping: {
          getPNForLID: async jid => jid === '90001@lid' ? '2348101268386@s.whatsapp.net' : undefined,
          getLIDForPN: async jid => jid === '2348101268386@s.whatsapp.net' ? '90001@lid' : undefined
        }
      }
    };
    expect(await jidMatchesAnyBotIdentity('90001@lid', ['2348101268386@s.whatsapp.net'], sock)).toBe(true);
    expect(await jidMatchesAnyBotIdentity('2348101268386@s.whatsapp.net', ['90001@lid'], sock)).toBe(true);
    expect(await jidMatchesAnyBotIdentity('90002@lid', ['2348101268386@s.whatsapp.net'], sock)).toBe(false);
  });

  it('requires an explicit mention or reply to start a group conversation', () => {
    expect(isExplicitlyAddressedInGroup({ isMention: true })).toBe(true);
    expect(isExplicitlyAddressedInGroup({ isReplyToBot: true })).toBe(true);
    expect(isExplicitlyAddressedInGroup({})).toBe(false);
  });

  it('allows context-dependent follow-ups while the same participant has a recent bot reply', () => {
    expect(hasActiveGroupFollowup(recentHistory, now, 10 * 60_000, 'Explain that in simpler terms')).toBe(true);
    expect(hasActiveGroupFollowup(recentHistory, now, 10 * 60_000, 'Give me another example')).toBe(true);
    expect(hasActiveGroupFollowup(recentHistory, now, 10 * 60_000, 'Example of plants that benefit from this are?')).toBe(true);
  });

  it('does not treat ordinary greetings or unrelated new questions as follow-ups', () => {
    expect(hasContextualFollowupIntent('guy how far')).toBe(false);
    expect(hasContextualFollowupIntent('My guy how far')).toBe(false);
    expect(hasContextualFollowupIntent("what's popping")).toBe(false);
    expect(hasContextualFollowupIntent('wetin you mean')).toBe(true);
    expect(hasContextualFollowupIntent('explain am')).toBe(true);
    expect(hasContextualFollowupIntent('ṣàlàyé')).toBe(true);
    expect(hasActiveGroupFollowup(recentHistory, now, 10 * 60_000, 'What is marketing?')).toBe(false);
    expect(hasActiveGroupFollowup(recentHistory, now, 10 * 60_000, 'What is photosynthesis?')).toBe(false);
  });

  it('expires follow-up access after ten minutes', () => {
    const oldHistory = [{ name: 'Forge Bot', text: 'Earlier answer', at: now - 10 * 60_000 - 1 }];
    expect(hasActiveGroupFollowup(oldHistory, now, 10 * 60_000, 'Explain that again')).toBe(false);
  });

  it('does not activate without a previous bot reply', () => {
    expect(hasActiveGroupFollowup([{ name: 'Member', text: 'Hello', at: now }], now, 10 * 60_000, 'Explain that again')).toBe(false);
  });

  it('does not activate for malformed, future-dated, or missing timestamps', () => {
    expect(hasActiveGroupFollowup(null, now, 10 * 60_000, 'Explain that again')).toBe(false);
    expect(hasActiveGroupFollowup([{ name: 'Forge Bot', text: 'Hi', at: now + 1 }], now, 10 * 60_000, 'Explain that again')).toBe(false);
    expect(hasActiveGroupFollowup([{ name: 'Forge Bot', text: 'Hi' }], now, 10 * 60_000, 'Explain that again')).toBe(false);
  });

  it('keeps follow-up eligibility dependent on the caller-provided individual transcript', () => {
    const anotherMembersHistory = [{ name: 'Member', text: 'Hello', at: now - 1000 }];
    expect(hasActiveGroupFollowup(anotherMembersHistory, now, 10 * 60_000, 'Explain that again')).toBe(false);
  });
});
