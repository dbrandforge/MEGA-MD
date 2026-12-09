import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({}));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSetting: vi.fn(async (_chatId, key) => state[key] ?? {}),
    getSettingResult: vi.fn(async (_chatId, key) => ({
      ok: true,
      found: Object.prototype.hasOwnProperty.call(state, key),
      value: Object.prototype.hasOwnProperty.call(state, key) ? state[key] : null
    })),
    saveSettingVerified: vi.fn(async (_chatId, key, value) => { state[key] = value; return true; })
  }
}));
vi.mock('../../plugins/gender.js', () => ({ getUserGender: vi.fn(async () => 'guy') }));
vi.mock('../../data/todLists.js', () => ({ getTruths: vi.fn(() => Array.from({ length: 220 }, (_, i) => `Private adult truth ${i}`)) }));
vi.mock('../../plugins/daylock.js', () => ({ isGameAllowed: vi.fn(async () => ({ ok: true })) }));
vi.mock('../../lib/featureGroups.js', () => ({ isFeatureGroup: vi.fn(() => true) }));
vi.mock('../../lib/whatsappIdentity.js', () => ({
  canonicalWhatsAppUserId: vi.fn(async (_sock, id) => id),
  sameWhatsAppUser: vi.fn(async (_sock, a, b) => a === b)
}));

import pickYourSinPlugin, { beginPickYourSinSession, handlePickYourSinMessage, resetPickYourSinDailyCount, recoverPickYourSinPlayer, replacePickYourSinPlayer, resumePickYourSinSessions } from '../../plugins/pick-your-sin.js';

const chatId = '120363000000000000@g.us';
const goodTruthAnswer = 'I remember that moment clearly because it happened after our first date and changed how I felt.';
const players = Array.from({ length: 5 }, (_, i) => `23480000000${i}@s.whatsapp.net`);
const colorMessage = text => ({
  key: { fromMe: false },
  message: { extendedTextMessage: { text, contextInfo: { mentionedJid: ['234899999999@s.whatsapp.net'] } } }
});

describe('Pick Your Sin sessions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const key of Object.keys(state)) delete state[key];
  });
  afterEach(() => vi.useRealTimers());

  it('does not revive a Pick Your Sin prompt that exceeded its ten-minute inactivity window', async () => {
    const player = players[0];
    state.pickYourSinSessions = {
      pys_old: {
        id: 'pys_old',
        status: 'active',
        createdAt: Date.now() - 60 * 60 * 1000,
        players: [player],
        playerStates: {
          [player]: {
            status: 'active',
            waiting: true,
            waitingSince: Date.now() - (10 * 60 * 1000) - 1,
            inactivityToken: 'old-token',
            currentType: 'truth',
            currentCard: 'Old truth prompt',
            step: 1
          }
        },
        recoveryArchives: {}
      }
    };
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'unexpected-resume' } })) };

    await resumePickYourSinSessions(sock, chatId);

    expect(state.pickYourSinSessions.pys_old.playerStates[player]).toMatchObject({
      status: 'out',
      waiting: false,
      waitingForReplacement: true,
      inactivityToken: null
    });
    expect(state.pickYourSinSessions.pys_old.playerStates[player].replacementDeadlineAt).toBeGreaterThan(Date.now());
    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it('does not reopen a Pick Your Sin replacement window after the full 25-minute inactivity period', async () => {
    const player = players[0];
    state.pickYourSinSessions = {
      pys_old: {
        id: 'pys_old',
        status: 'active',
        players: [player],
        playerStates: {
          [player]: {
            status: 'active',
            waiting: true,
            waitingSince: Date.now() - (26 * 60 * 1000),
            inactivityToken: 'expired-token',
            currentType: 'truth',
            currentCard: 'Old truth prompt',
            step: 1
          }
        },
        recoveryArchives: {}
      }
    };
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'unexpected-resume' } })) };

    await resumePickYourSinSessions(sock, chatId);

    expect(state.pickYourSinSessions.pys_old.playerStates[player]).toMatchObject({
      status: 'out',
      waiting: false,
      waitingForReplacement: false,
      replacementExpired: true,
      replacementDeadlineAt: null
    });
    expect(state.pickYourSinSessions.pys_old.status).toBe('complete');
    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it('creates five independent players with 150 truths and 30 dares per colour and gender', async () => {
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'announcement' } })) };
    await beginPickYourSinSession(sock, chatId, players, '234899999999@s.whatsapp.net');

    const session = Object.values(state.pickYourSinSessions)[0];
    expect(session.players).toHaveLength(5);
    expect(Object.keys(session.playerStates)).toHaveLength(5);
    for (const color of ['red', 'yellow', 'orange', 'ash']) {
      const deck = session.decks[`guy:${color}`];
      expect(deck.truths).toHaveLength(150);
      expect(deck.dares).toHaveLength(30);
    }
  });

  it('requires a reply to the colour prompt or a bot mention before accepting a colour', async () => {
    let sent = 0;
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } }))
    };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');

    const session = Object.values(state.pickYourSinSessions)[0];
    const promptId = session.playerStates[players[0]].colorPromptMessageId;
    expect(promptId).toBeTruthy();
    const sentBefore = sock.sendMessage.mock.calls.length;

    const unaddressed = await handlePickYourSinMessage(sock, chatId, {
      key: { id: 'ordinary-red', fromMe: false },
      message: { conversation: 'red' }
    }, 'red', players[0]);

    expect(unaddressed).toBe(false);
    expect(sock.sendMessage).toHaveBeenCalledTimes(sentBefore);
    expect(state.pickYourSinSessions[session.id].playerStates[players[0]].color).toBeNull();

    const replied = await handlePickYourSinMessage(sock, chatId, {
      key: { id: 'reply-red', fromMe: false },
      message: {
        extendedTextMessage: {
          text: 'red',
          contextInfo: { stanzaId: promptId, participant: sock.user.id }
        }
      }
    }, 'red', players[0]);

    expect(replied).toBe(true);
    expect(state.pickYourSinSessions[session.id].playerStates[players[0]].color).toBe('red');
  });

  it('matches canonical participant IDs without repeated WhatsApp identity comparisons', async () => {
    const identity = await import('../../lib/whatsappIdentity.js');
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn(async () => ({ key: { id: 'bot-prompt' } }))
    };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    vi.mocked(identity.sameWhatsAppUser).mockClear();

    const handled = await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[4]);

    expect(handled).toBe(true);
    expect(identity.sameWhatsAppUser).not.toHaveBeenCalled();
  });

  it('never repeats a truth between different players in the same session', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[1]);
    const session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].currentCard).not.toBe(session.playerStates[players[1]].currentCard);
    expect(session.usedPromptKeys).toHaveLength(2);
  });
  it('drops a PICK YOUR SIN message that becomes stale while waiting for the group lock', async () => {
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn(async () => ({ key: { id: 'announcement' } }))
    };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');

    let releasePrompt;
    const blockedPrompt = new Promise(resolve => { releasePrompt = resolve; });
    let blockNextSend = true;
    sock.sendMessage.mockImplementation(async () => {
      if (blockNextSend) {
        blockNextSend = false;
        await blockedPrompt;
      }
      return { key: { id: 'prompt-after-lock' } };
    });

    const first = handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    await Promise.resolve();
    await Promise.resolve();

    const queuedAt = Date.now();
    const staleWhenProcessed = {
      key: {
        remoteJid: chatId,
        participant: players[0],
        id: 'queued-picksin-message',
        fromMe: false
      },
      messageTimestamp: Math.floor(queuedAt / 1000),
      message: {
        extendedTextMessage: {
          text: 'A sufficiently detailed truth answer that should never be processed after becoming stale.',
          contextInfo: { mentionedJid: ['234899999999@s.whatsapp.net'] }
        }
      }
    };
    const queued = handlePickYourSinMessage(
      sock, chatId, staleWhenProcessed,
      'A sufficiently detailed truth answer that should never be processed after becoming stale.',
      players[0]
    );

    await vi.advanceTimersByTimeAsync(181_000);
    releasePrompt();
    await first;
    const sentBeforeQueuedSettled = sock.sendMessage.mock.calls.length;
    const handled = await queued;

    expect(handled).toBe(false);
    expect(sock.sendMessage).toHaveBeenCalledTimes(sentBeforeQueuedSettled);
  });

  it('does not give the same underlying action dare to players in different colours', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    const session = Object.values(state.pickYourSinSessions)[0];
    session.playerStates[players[0]].step = 5;
    session.playerStates[players[1]].step = 5;

    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    await handlePickYourSinMessage(sock, chatId, colorMessage('yellow'), 'yellow', players[1]);

    const updated = Object.values(state.pickYourSinSessions)[0];
    expect(updated.playerStates[players[0]].currentType).toBe('dare');
    expect(updated.playerStates[players[1]].currentType).toBe('dare');
    expect(updated.playerStates[players[0]].currentCard).not.toBe(updated.playerStates[players[1]].currentCard);
    expect(updated.usedPromptKeys.slice(-2)).toEqual(['dare-001', 'dare-002']);
  });

  it('does not send a schedule-bypass reply to ordinary messages from an active player', async () => {
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: 'prompt' } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    const { isGameAllowed } = await import('../../plugins/daylock.js');
    vi.mocked(isGameAllowed).mockClear();
    const sentBefore = sock.sendMessage.mock.calls.length;

    const handled = await handlePickYourSinMessage(sock, chatId, {
      key: { id: 'ordinary-1', fromMe: false },
      message: { conversation: 'just chatting with everyone' }
    }, 'just chatting with everyone', players[0]);

    expect(handled).toBe(false);
    expect(sock.sendMessage).toHaveBeenCalledTimes(sentBefore);
    expect(isGameAllowed).not.toHaveBeenCalled();
  });

  it('requires a different colour on consecutive turns and enforces the cooldown', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');

    await handlePickYourSinMessage(sock, chatId, colorMessage('❤️'), '❤️', players[0]);
    let session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].color).toBe('red');
    const firstPromptId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: firstPromptId } } }
    }, goodTruthAnswer, players[0]);
    const afterAnswer = sock.sendMessage.mock.calls.length;

    await vi.advanceTimersByTimeAsync(29_999);
    expect(sock.sendMessage).toHaveBeenCalledTimes(afterAnswer);
    await vi.advanceTimersByTimeAsync(1);
    expect(sock.sendMessage).toHaveBeenCalledTimes(afterAnswer + 1);

    await handlePickYourSinMessage(sock, chatId, colorMessage('yellow'), 'yellow', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].step).toBe(1);
    expect(session.playerStates[players[0]].color).toBe('yellow');
  });

  it('rejects one-word and yes/no truth replies without advancing the player', async () => {
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: 'prompt' } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    const session = Object.values(state.pickYourSinSessions)[0];
    const promptId = session.playerStates[players[0]].questionMessageId;
    const reply = answer => ({
      key: { fromMe: false },
      message: { extendedTextMessage: { text: answer, contextInfo: { stanzaId: promptId } } }
    });

    await handlePickYourSinMessage(sock, chatId, reply('No'), 'No', players[0]);
    let player = Object.values(state.pickYourSinSessions)[0].playerStates[players[0]];
    expect(player.step).toBe(0);
    expect(player.waiting).toBe(true);

    await handlePickYourSinMessage(sock, chatId, reply('I have not'), 'I have not', players[0]);
    player = Object.values(state.pickYourSinSessions)[0].playerStates[players[0]];
    expect(player.step).toBe(0);
    expect(player.waiting).toBe(true);

    await handlePickYourSinMessage(sock, chatId, reply(goodTruthAnswer), goodTruthAnswer, players[0]);
    player = Object.values(state.pickYourSinSessions)[0].playerStates[players[0]];
    expect(player.step).toBe(1);
    expect(player.waiting).toBe(false);
  });

  it('requires dare proof as voice note, image or video and rejects text-only replies', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);

    const colors = ['ash', 'red', 'ash', 'red', 'ash'];
    for (const color of colors) {
      let session = Object.values(state.pickYourSinSessions)[0];
      const promptId = session.playerStates[players[0]].questionMessageId;
      await handlePickYourSinMessage(sock, chatId, {
        key: { fromMe: false },
        message: { extendedTextMessage: { text: goodTruthAnswer, contextInfo: { stanzaId: promptId } } }
      }, goodTruthAnswer, players[0]);
      await vi.advanceTimersByTimeAsync(30_000);
      await handlePickYourSinMessage(sock, chatId, colorMessage(color), color, players[0]);
    }

    let session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].currentType).toBe('dare');
    const dareId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { text: 'Done', contextInfo: { stanzaId: dareId } } }
    }, 'Done', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].step).toBe(5);
    expect(session.playerStates[players[0]].waiting).toBe(true);

    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { imageMessage: { caption: 'Completed', contextInfo: { stanzaId: dareId } } }
    }, 'Completed', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].step).toBe(6);
    expect(session.playerStates[players[0]].waiting).toBe(false);
  });

  it('requires a bot-prompt reply for view-once dare media and records response metadata only', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);

    const nextColors = ['ash', 'red', 'ash', 'red', 'ash'];
    for (const color of nextColors) {
      const session = Object.values(state.pickYourSinSessions)[0];
      const promptId = session.playerStates[players[0]].questionMessageId;
      await handlePickYourSinMessage(sock, chatId, {
        key: { fromMe: false },
        message: { extendedTextMessage: { text: goodTruthAnswer, contextInfo: { stanzaId: promptId } } }
      }, goodTruthAnswer, players[0]);
      await vi.advanceTimersByTimeAsync(30_000);
      await handlePickYourSinMessage(sock, chatId, colorMessage(color), color, players[0]);
    }

    let session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].currentType).toBe('dare');
    const darePromptId = session.playerStates[players[0]].questionMessageId;
    const unquoted = await handlePickYourSinMessage(sock, chatId, {
      key: { id: 'unquoted-view-once-proof', fromMe: false },
      message: { viewOnceMessageV2: { message: { videoMessage: {} } } }
    }, '', players[0]);
    expect(unquoted).toBe(false);
    expect(session.playerStates[players[0]].step).toBe(5);
    expect(session.playerStates[players[0]].waiting).toBe(true);

    const handled = await handlePickYourSinMessage(sock, chatId, {
      key: { id: 'view-once-dare-proof', fromMe: false },
      message: {
        viewOnceMessageV2: {
          message: {
            videoMessage: {
              contextInfo: { stanzaId: darePromptId, participant: sock.user.id }
            }
          }
        }
      }
    }, '', players[0]);

    session = Object.values(state.pickYourSinSessions)[0];
    expect(handled).toBe(true);
    expect(session.playerStates[players[0]].step).toBe(6);
    expect(session.playerStates[players[0]].responses.at(-1)).toMatchObject({
      type: 'dare', mediaKind: 'video', messageId: 'view-once-dare-proof', viewOnce: true
    });
  });

  it('rejects non-selected participants', async () => {
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'announcement' } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    const handled = await handlePickYourSinMessage(
      sock,
      chatId,
      colorMessage('red'),
      'red',
      '234811111111@s.whatsapp.net'
    );
    expect(handled).toBe(false);
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('allows one pass on a truth only and rejects pass on a dare', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    let session = Object.values(state.pickYourSinSessions)[0];
    let promptId = session.playerStates[players[0]].questionMessageId;
    const passMessage = { key: { fromMe: false }, message: { extendedTextMessage: { contextInfo: { stanzaId: promptId } } } };

    await handlePickYourSinMessage(sock, chatId, passMessage, 'pass', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].passUsed).toBe(true);
    expect(session.playerStates[players[0]].step).toBe(0);

    await vi.advanceTimersByTimeAsync(30_000);
    await handlePickYourSinMessage(sock, chatId, colorMessage('green'), 'green', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    promptId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: promptId } } }
    }, goodTruthAnswer, players[0]);

    const colors = ['yellow', 'orange', 'red', 'green'];
    for (const color of colors) {
      await vi.advanceTimersByTimeAsync(30_000);
      await handlePickYourSinMessage(sock, chatId, colorMessage(color), color, players[0]);
      session = Object.values(state.pickYourSinSessions)[0];
      promptId = session.playerStates[players[0]].questionMessageId;
      await handlePickYourSinMessage(sock, chatId, {
        key: { fromMe: false },
        message: { extendedTextMessage: { contextInfo: { stanzaId: promptId } } }
      }, goodTruthAnswer, players[0]);
    }
    await vi.advanceTimersByTimeAsync(30_000);
    await handlePickYourSinMessage(sock, chatId, colorMessage('yellow'), 'yellow', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].currentType).toBe('dare');
    const dareId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: dareId } } }
    }, 'pass', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].step).toBe(5);
    expect(session.playerStates[players[0]].passUsed).toBe(true);
    expect(session.playerStates[players[0]].waiting).toBe(true);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('only be used on a TRUTH');
  });

  it('does not consume the pass when a participant tries to use it on a dare', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);

    const colors = ['green', 'yellow', 'orange', 'red', 'green'];
    for (const color of colors) {
      let session = Object.values(state.pickYourSinSessions)[0];
      let promptId = session.playerStates[players[0]].questionMessageId;
      await handlePickYourSinMessage(sock, chatId, {
        key: { fromMe: false },
        message: { extendedTextMessage: { contextInfo: { stanzaId: promptId } } }
      }, goodTruthAnswer, players[0]);
      await vi.advanceTimersByTimeAsync(30_000);
      await handlePickYourSinMessage(sock, chatId, colorMessage(color), color, players[0]);
    }

    const session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].currentType).toBe('dare');
    const dareId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: dareId } } }
    }, 'pass', players[0]);
    const after = Object.values(state.pickYourSinSessions)[0].playerStates[players[0]];
    expect(after.step).toBe(5);
    expect(after.passUsed).toBe(false);
    expect(after.waiting).toBe(true);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('only be used on a TRUTH');
  });

  it('reminds at five minutes and removes only the inactive player at ten minutes', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(sock.sendMessage.mock.calls.some(([, content]) => content.text?.includes('five more minutes') && content.mentions?.includes(players[0]))).toBe(true);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    let session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].status).toBe('out');
    expect(session.playerStates[players[0]].waitingForReplacement).toBe(true);
    expect(session.playerStates[players[1]].status).toBe('active');
    expect(session.playerStates[players[0]].replacementDeadlineAt)
      .toBe(session.playerStates[players[0]].removedAt + 15 * 60 * 1000);

    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]].replacementExpired).toBe(true);
    expect(session.playerStates[players[1]].status).toBe('active');
  });
  it('exposes resetday as a tagged-player admin command', async () => {
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    state.pickYourSinDailyCompletions = { [day]: [players[0], players[1]] };
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'reply' } })) };
    const message = {
      key: { remoteJid: chatId, participant: 'admin@s.whatsapp.net' },
      message: { extendedTextMessage: { text: '.picksin resetday @user', contextInfo: { mentionedJid: [players[0]] } } }
    };

    await pickYourSinPlugin.handler(sock, message, ['resetday'], { chatId, senderId: 'admin@s.whatsapp.net' });
    expect(state.pickYourSinDailyCompletions[day]).toEqual([players[1]]);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('daily completion has been cleared');
  });

  it('allows an admin reset helper to clear only the selected player from today’s completion list', async () => {
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    state.pickYourSinDailyCompletions = { [day]: [players[0], players[1]] };

    const result = await resetPickYourSinDailyCount(chatId, players[0]);
    expect(result).toEqual({ reset: true, count: 1 });
    expect(state.pickYourSinDailyCompletions[day]).toEqual([players[1]]);

    const missing = await resetPickYourSinDailyCount(chatId, players[0]);
    expect(missing).toEqual({ reset: false, count: 1 });
    expect(state.pickYourSinDailyCompletions[day]).toEqual([players[1]]);
  });

  it('blocks a participant who has already completed today', async () => {
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    state.pickYourSinDailyCompletions = { [day]: [players[0]] };
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'announcement' } })) };
    await expect(beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net'))
      .rejects.toThrow('already completed PICK YOUR SIN today');
  });

  it('restores the original player with the same card, colour and step inside the 15-minute window', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players.slice(0, 2), 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    const session = Object.values(state.pickYourSinSessions)[0];
    const original = session.playerStates[players[0]];
    const savedCard = original.currentCard;
    original.step = 4;
    original.passUsed = true;

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(original.status).toBe('out');
    expect(original.waitingForReplacement).toBe(true);
    expect(await recoverPickYourSinPlayer(sock, chatId, players[0])).toBe(true);

    const restored = Object.values(state.pickYourSinSessions)[0].playerStates[players[0]];
    expect(restored).toMatchObject({
      status: 'active', step: 4, color: 'red', passUsed: true,
      currentCard: savedCard, waiting: true, waitingForReplacement: false
    });
    expect(restored.questionMessageId).toBe(`bot-${sent}`);
  });

  it('gives a substitute a completely fresh PICK YOUR SIN state', async () => {
    let sent = 0;
    const sock = { user: { id: '234899999999:1@s.whatsapp.net' }, sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } })) };
    await beginPickYourSinSession(sock, chatId, players.slice(0, 2), 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    const session = Object.values(state.pickYourSinSessions)[0];
    const original = session.playerStates[players[0]];
    original.step = 8;
    original.passUsed = true;
    original.currentCard = 'The removed player’s saved card';
    original.currentType = 'dare';

    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(await replacePickYourSinPlayer(sock, chatId, players[0], players[2])).toBe(true);

    const updated = Object.values(state.pickYourSinSessions)[0];
    expect(updated.players).toContain(players[2]);
    expect(updated.players).not.toContain(players[0]);
    expect(updated.playerStates[players[2]]).toMatchObject({
      status: 'active', step: 0, color: null, lastColor: null,
      awaitingColor: true, passUsed: false, currentCard: null,
      currentType: null, waiting: false
    });

    expect(await recoverPickYourSinPlayer(sock, chatId, players[0])).toBe(true);
    const restored = Object.values(state.pickYourSinSessions)[0];
    expect(restored.players).toContain(players[0]);
    expect(restored.players).not.toContain(players[2]);
    expect(restored.playerStates[players[0]]).toMatchObject({
      status: 'active', step: 8, color: 'red', passUsed: true,
      currentCard: 'The removed player’s saved card', currentType: 'dare'
    });
    expect(restored.playerStates[players[2]]).toBeUndefined();
  });


  it('does not let a delayed cooldown callback overwrite a colour choice made at the 30-second boundary', async () => {
    let sent = 0;
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } }))
    };
    await beginPickYourSinSession(sock, chatId, players, 'admin@s.whatsapp.net');
    await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', players[0]);
    let session = Object.values(state.pickYourSinSessions)[0];
    const firstPromptId = session.playerStates[players[0]].questionMessageId;
    await handlePickYourSinMessage(sock, chatId, {
      key: { fromMe: false },
      message: { extendedTextMessage: { contextInfo: { stanzaId: firstPromptId } } }
    }, goodTruthAnswer, players[0]);

    // Move wall-clock time to the cooldown boundary without firing the timer.
    vi.setSystemTime(new Date(Date.now() + 30_000));
    await handlePickYourSinMessage(sock, chatId, colorMessage('yellow'), 'yellow', players[0]);
    session = Object.values(state.pickYourSinSessions)[0];
    const selectedPromptId = session.playerStates[players[0]].questionMessageId;
    expect(session.playerStates[players[0]]).toMatchObject({
      step: 1, color: 'yellow', waiting: true, awaitingColor: false, nextPromptToken: null
    });

    await vi.advanceTimersByTimeAsync(0);
    session = Object.values(state.pickYourSinSessions)[0];
    expect(session.playerStates[players[0]]).toMatchObject({
      step: 1, color: 'yellow', waiting: true, awaitingColor: false,
      questionMessageId: selectedPromptId
    });
  });

  it('requires .picksin resume to target exactly one removed participant', async () => {
    let sent = 0;
    const sock = {
      user: { id: '234899999999:1@s.whatsapp.net' },
      sendMessage: vi.fn(async () => ({ key: { id: `bot-${++sent}` } }))
    };
    await beginPickYourSinSession(sock, chatId, players.slice(0, 2), 'admin@s.whatsapp.net');
    for (const player of players.slice(0, 2)) {
      await handlePickYourSinMessage(sock, chatId, colorMessage('red'), 'red', player);
    }
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    const before = Object.values(state.pickYourSinSessions)[0];
    expect(before.playerStates[players[0]].status).toBe('out');
    expect(before.playerStates[players[1]].status).toBe('out');

    const message = {
      key: { remoteJid: chatId, participant: 'admin@s.whatsapp.net' },
      message: { extendedTextMessage: {
        text: '.picksin resume @player',
        contextInfo: { mentionedJid: [players[0]] }
      } }
    };
    await pickYourSinPlugin.handler(sock, message, ['resume'], { chatId, senderId: 'admin@s.whatsapp.net' });

    const after = Object.values(state.pickYourSinSessions)[0];
    expect(after.playerStates[players[0]].status).toBe('active');
    expect(after.playerStates[players[0]].waiting).toBe(true);
    expect(after.playerStates[players[1]].status).toBe('out');
    expect(after.playerStates[players[1]].waitingForReplacement).toBe(true);
  });

  it('does not globally resume or re-prompt players when .picksin resume has no single mention', async () => {
    const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'reply' } })) };
    await beginPickYourSinSession(sock, chatId, players.slice(0, 2), 'admin@s.whatsapp.net');
    const before = Object.values(state.pickYourSinSessions)[0];
    const beforePrompts = sock.sendMessage.mock.calls.length;
    const message = {
      key: { remoteJid: chatId, participant: 'admin@s.whatsapp.net' },
      message: { extendedTextMessage: { text: '.picksin resume' } }
    };
    await pickYourSinPlugin.handler(sock, message, ['resume'], { chatId, senderId: 'admin@s.whatsapp.net' });
    const after = Object.values(state.pickYourSinSessions)[0];
    expect(after.players).toEqual(before.players);
    expect(sock.sendMessage).toHaveBeenCalledTimes(beforePrompts + 1);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('Tag exactly one removed participant');
  });

});
