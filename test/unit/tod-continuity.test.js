import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSetting: vi.fn(),
    saveSettingVerified: vi.fn()
  }
}));

vi.mock('../../plugins/daylock.js', () => ({
  isGameAllowed: vi.fn().mockResolvedValue({ ok: true })
}));

import store from '../../lib/lightweight_store.js';
import { handleTodReply, getTodDareResponseType } from '../../plugins/tod.js';

const chatId = '120363000000000000@g.us';
const senderId = '234800000000@s.whatsapp.net';
const activeSession = () => ({
  tod_1: {
    id: 'tod_1',
    status: 'active',
    players: [senderId],
    mode: 'solo',
    starterGender: 'guy',
    currentType: 'truth',
    currentPrompt: 'Tell the group about a difficult decision you made and what you learned from it.',
    waitingFor: senderId,
    round: 3,
    questionMessageId: 'prompt-message-1',
    lastActivity: Date.now(),
    warningSent: false
  }
});

describe('Truth or Dare reply continuity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    store.getSetting.mockImplementation(async () => activeSession());
    store.saveSettingVerified.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advances only when the active player replies to the exact current prompt', async () => {
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: 'next-message' } })
    };
    const message = {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: 'prompt-message-1' } } }
    };

    const handled = await handleTodReply(sock, chatId, senderId, 'I chose to change my course after talking with my family because I realised the first option was not right for me.', message);

    expect(handled).toBe(true);
    expect(store.saveSettingVerified).toHaveBeenCalledWith(
      chatId,
      'todSessions',
      expect.objectContaining({
        tod_1: expect.objectContaining({
          advancing: true,
          questionsCompleted: { [senderId]: 1 },
          lastCompletedBy: senderId
        })
      })
    );
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
  });


  it('enforces a 30-second cooldown before the next TOD prompt', async () => {
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: 'next-message' } })
    };
    const message = {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: 'prompt-message-1' } } }
    };

    await handleTodReply(sock, chatId, senderId, 'I spoke with my family and explained why I made that difficult decision.', message);

    expect(store.saveSettingVerified).toHaveBeenCalledWith(
      chatId,
      'todSessions',
      expect.objectContaining({
        tod_1: expect.objectContaining({
          advancing: true,
          nextQuestionAt: expect.any(Number)
        })
      })
    );
    const saved = store.saveSettingVerified.mock.calls.find(call => call[1] === 'todSessions')?.[2]?.tod_1;
    expect(saved.nextQuestionAt - Date.now()).toBe(30_000);
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('does not advance for an unrelated message from the active player', async () => {
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn() };
    const message = {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: 'some-other-message' } } }
    };

    const handled = await handleTodReply(sock, chatId, senderId, 'Unrelated chat', message);

    expect(handled).toBe(false);
    expect(store.saveSettingVerified).not.toHaveBeenCalled();
    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['Send a 20-second voice note explaining your answer.', 'voice'],
    ['Take a fresh photo of your favourite meal.', 'image'],
    ['Record a short video acting out the scene.', 'video'],
    ['Write a five-line advert in Pidgin.', 'text']
  ])('classifies the required proof type for a dare', (prompt, expected) => {
    expect(getTodDareResponseType(prompt)).toBe(expected);
  });

  it('rejects a one-word truth answer without advancing the active round', async () => {
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn().mockResolvedValue({}) };
    const message = {
      key: { fromMe: false },
      message: { conversation: 'nest', extendedTextMessage: { contextInfo: { stanzaId: 'prompt-message-1' } } }
    };
    const handled = await handleTodReply(sock, chatId, senderId, 'nest', message);
    expect(handled).toBe(true);
    expect(store.saveSettingVerified).not.toHaveBeenCalled();
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('at least 12 words');
  });

  it('requires the media type specified by an active dare before advancing', async () => {
    store.getSetting.mockImplementation(async () => ({
      tod_1: {
        ...activeSession().tod_1,
        currentType: 'dare',
        currentPrompt: 'Send a 15-second voice note explaining your favourite Nigerian snack.'
      }
    }));
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn().mockResolvedValue({}) };
    const message = {
      key: { fromMe: false },
      message: { conversation: 'I have completed the dare now', extendedTextMessage: { contextInfo: { stanzaId: 'prompt-message-1' } } }
    };
    const handled = await handleTodReply(sock, chatId, senderId, 'I have completed the dare now', message);
    expect(handled).toBe(true);
    expect(store.saveSettingVerified).not.toHaveBeenCalled();
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('requires a voice note');
  });

  it('does not let a non-player advance the active Truth or Dare turn', async () => {
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn() };
    const other = '234800000009@s.whatsapp.net';
    const message = {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { mentionedJid: ['234899999999@s.whatsapp.net'] } } }
    };
    const handled = await handleTodReply(sock, chatId, other, '@234899999999 I have a detailed answer to the question.', message);
    expect(handled).toBe(false);
    expect(store.saveSettingVerified).not.toHaveBeenCalled();
    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it('accepts a voice-note proof when the active dare explicitly requires one', async () => {
    store.getSetting.mockImplementation(async () => ({
      tod_1: {
        ...activeSession().tod_1,
        currentType: 'dare',
        currentPrompt: 'Send a 15-second voice note explaining your favourite Nigerian snack.'
      }
    }));
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn().mockResolvedValue({}) };
    const message = {
      key: { fromMe: false },
      message: { audioMessage: { ptt: true, seconds: 12, contextInfo: { stanzaId: 'prompt-message-1' } } }
    };
    const handled = await handleTodReply(sock, chatId, senderId, '', message);
    expect(handled).toBe(true);
    expect(store.saveSettingVerified).toHaveBeenCalled();
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('is done');
  });

  it('accepts a direct bot mention from the player currently expected to answer', async () => {
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn().mockResolvedValue({ key: { id: 'next-message' } })
    };
    const message = {
      key: { fromMe: false },
      message: {
        extendedTextMessage: {
          contextInfo: { mentionedJid: ['234899999999@s.whatsapp.net'] }
        }
      }
    };

    const handled = await handleTodReply(sock, chatId, senderId, '@234899999999 I want to explain what happened and why I made that choice.', message);

    expect(handled).toBe(true);
    expect(store.saveSettingVerified).toHaveBeenCalled();
  });
});
