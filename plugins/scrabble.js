import { randomBytes } from 'node:crypto';
import store from '../lib/lightweight_store.js';
import { isGameAllowed } from './daylock.js';
import { resolveGameIdentity } from '../lib/gameIdentity.js';
import {
  createScrabbleGame, makeScrabblePlay, passScrabbleTurn, exchangeScrabbleTiles,
  getScrabbleBoardText
} from '../lib/scrabbleEngine.js';

const STATE_KEY = 'scrabbleSessions';
const scrabbleSessionQueues = new Map();
const mention = id => '@' + String(id || '').split('@')[0].split(':')[0];
export function scrabbleIdentitySet(message, context = {}) {
  const values = [
    context.senderId, context.senderIdAlt, context.participantAlt,
    message?.key?.participant, message?.key?.participantAlt,
    message?.participant, message?.participantAlt
  ].filter(Boolean).map(value => String(value).replace(/:([0-9]+)@/, '@'));
  return [...new Set(values)];
}
const isSamePlayer = (stored, identities = []) =>
  Boolean(stored && identities.some(id => id === stored));
const mentionsIn = message => message?.message?.extendedTextMessage?.contextInfo?.mentionedJid
  || message?.message?.imageMessage?.contextInfo?.mentionedJid || [];
const makeId = () => randomBytes(2).toString('hex').toUpperCase();

async function sendRack(sock, player, game, groupId) {
  const rack = (game.state.racks[player] || []).map(tile => tile.blank ? '?' : tile.letter).join(' ');
  try {
    await sock.sendMessage(player, {
      text: '🔤 *YOUR SCRABBLE RACK*\n\n' + (rack || 'No tiles') +
        '\n\nGroup: ' + groupId + '\nUse the game command in that group. Keep this rack private.'
    });
    return true;
  } catch (error) {
    console.error('[SCRABBLE] Private rack delivery failed:', error.stack || error);
    return false;
  }
}
async function sendRacks(sock, game, groupId) {
  for (const player of game.players) await sendRack(sock, player, game, groupId);
}
export function applyScrabbleInvalidAttempt(state, player) {
  state.invalidAttempts = state.invalidAttempts || {};
  const attempts = (Number(state.invalidAttempts[player]) || 0) + 1;
  state.invalidAttempts[player] = attempts;
  if (attempts < 3) return { passed: false, attempts, state };
  const currentIndex = state.players.indexOf(player);
  const opponent = state.players[(currentIndex + 1) % state.players.length];
  if (!opponent) return { passed: false, attempts, state, error: 'Scrabble opponent is missing.' };
  state.scores[opponent] = (state.scores[opponent] || 0) + 1;
  const result = passScrabbleTurn(state, player);
  if (!result.ok) return { passed: false, attempts, state, error: result.error };
  result.state.invalidAttempts = result.state.invalidAttempts || {};
  result.state.invalidAttempts[player] = 0;
  return { passed: true, attempts, opponent, state: result.state };
}

export function scoreText(state) {
  return state.players.map((player, index) => (index + 1) + '. ' + mention(player) + ' — ' + state.scores[player] + ' pts').join('\n');
}
function matchForPlayer(sessions, identities) {
  return Object.values(sessions.matches || {}).find(match =>
    match.status === 'active' && match.players.some(player => isSamePlayer(player, identities))
  );
}
function boardMessage(match) {
  return '🔤 *SCRABBLE · MATCH ' + match.id + '*\n' + getScrabbleBoardText(match.state.board) +
    '\n\n' + scoreText(match.state) +
    '\nTiles remaining: ' + match.state.bag.length +
    '\nTurn: ' + mention(match.state.turn);
}
function helpText(prefix = '.') {
  return '🔤 *SCRABBLE — TWO-PLAYER WORD GAME*\n\n' +
    '• ' + prefix + 'scrabble @player — challenge someone\n' +
    '• ' + prefix + 'scrabble accept [id] — accept a challenge\n' +
    '• ' + prefix + 'scrabble play H8 H HELLO — place a word (H = across, V = down)\n' +
    '• ' + prefix + 'scrabble board — show the 15×15 board\n' +
    '• ' + prefix + 'scrabble rack — retrieve your private rack\n' +
    '• ' + prefix + 'scrabble pass — pass your turn\n' +
    '• ' + prefix + 'scrabble exchange ABC — exchange rack tiles\n' +
    '• ' + prefix + 'scrabble status — scores and turn\n' +
    '• ' + prefix + 'scrabble resume — restore your saved match after reconnect\n' +
    '• ' + prefix + 'scrabble resign — resign the match\n\n' +
    'The first word must cover H8. Every new play must connect to the board. Cross-words are checked and scored. Premium squares, blanks, seven-tile bonuses and end-game rack values are applied.';
}

export default {
  command: 'scrabble',
  aliases: ['wordgame'],
  category: 'games',
  description: 'Play multiplayer Scrabble for 2–4 players on one shared board, with private racks and individual scoring.',
  usage: '.scrabble @player [@player2 @player3] | .scrabble accept ID | .scrabble play H8 H HELLO',
  groupOnly: false,
  cooldown: 1200,
  async handler(sock, message, args, context) {
    const chatId = context.chatId || message.key.remoteJid;
    const rawSenderId = context.senderId || message.key.participant || message.key.remoteJid;
    const queueGroupId = String(chatId).endsWith('@g.us') ? chatId : String(args[1] || 'direct');
    const queueKey = `${queueGroupId}:${STATE_KEY}`;
    const previous = scrabbleSessionQueues.get(queueKey) || Promise.resolve();
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    const tail = previous.then(() => hold);
    scrabbleSessionQueues.set(queueKey, tail);
    await previous;
    try {
    const senderIdentities = scrabbleIdentitySet(message, context);
    if (!senderIdentities.includes(rawSenderId)) senderIdentities.unshift(rawSenderId);
    const isGroup = String(chatId).endsWith('@g.us');
    const senderId = isGroup ? await resolveGameIdentity(sock, chatId, rawSenderId) : rawSenderId;
    if (!senderIdentities.includes(senderId)) senderIdentities.push(senderId);
    const channelInfo = context.channelInfo || {};
    const send = (text, extra = {}) => sock.sendMessage(chatId, { text, ...extra, ...channelInfo }, message ? { quoted: message } : {});
    const action = String(args[0] || 'help').toLowerCase();

    if (!isGroup) {
      if (action !== 'rack' || !String(args[1] || '').endsWith('@g.us')) {
        return send('For private rack access, send *.scrabble rack GROUP_ID* in this chat. Get GROUP_ID from the group game status.');
      }
      const groupId = String(args[1]);
      const resolvedSender = await resolveGameIdentity(sock, groupId, rawSenderId);
      if (resolvedSender && !senderIdentities.includes(resolvedSender)) senderIdentities.push(resolvedSender);
      const sessions = (await store.getSettingOrThrow(groupId, STATE_KEY)) || { matches: {}, challenges: {} };
      const match = matchForPlayer(sessions, senderIdentities);
      if (!match) return send('You are not a participant in an active Scrabble match in that group.');
      const playerId = match.players.find(player => isSamePlayer(player, senderIdentities));
      const rack = (match.state.racks[playerId] || []).map(tile => tile.blank ? '?' : tile.letter).join(' ');
      return send('🔤 *YOUR SCRABBLE RACK*\n\n' + (rack || 'No tiles') + '\n\nGroup: ' + groupId);
    }

    const access = await isGameAllowed(chatId, 'scrabble');
    if (!access.ok && !['help', 'rack', 'status', 'board'].includes(action)) return send(access.msg);
    const sessions = ((action === 'resume' && store.getSettingForGameResume)
      ? await store.getSettingForGameResume(chatId, STATE_KEY)
      : await store.getSettingOrThrow(chatId, STATE_KEY)) || { challenges: {}, matches: {} };
    if (!sessions.challenges) sessions.challenges = {};
    if (!sessions.matches) sessions.matches = {};
    const now = Date.now();
    let dirty = false;
    for (const challenge of Object.values(sessions.challenges)) {
      for (const field of ['from', 'to']) {
        if (String(challenge?.[field] || '').includes('@lid')) {
          const resolved = await resolveGameIdentity(sock, chatId, challenge[field]);
          if (resolved !== challenge[field]) { challenge[field] = resolved; dirty = true; }
        }
      }
    }
    for (const challenge of Object.values(sessions.challenges)) {
      if (Array.isArray(challenge?.invited)) {
        const resolved = [];
        for (const player of challenge.invited) resolved.push(String(player).includes('@lid') ? await resolveGameIdentity(sock, chatId, player) : player);
        if (resolved.some((player, index) => player !== challenge.invited[index])) { challenge.invited = [...new Set(resolved)]; dirty = true; }
      }
      if (Array.isArray(challenge?.accepted)) {
        const resolved = [];
        for (const player of challenge.accepted) resolved.push(String(player).includes('@lid') ? await resolveGameIdentity(sock, chatId, player) : player);
        if (resolved.some((player, index) => player !== challenge.accepted[index])) { challenge.accepted = [...new Set(resolved)]; dirty = true; }
      }
    }
    for (const match of Object.values(sessions.matches)) {
      for (const player of match?.players || []) {
        if (String(player || '').includes('@lid')) {
          const resolved = await resolveGameIdentity(sock, chatId, player);
          if (resolved !== player) {
            match.players = match.players.map(value => value === player ? resolved : value);
            if (match.state?.racks?.[player]) {
              match.state.racks[resolved] = match.state.racks[player];
              delete match.state.racks[player];
            }
            if (match.state?.scores && Object.hasOwn(match.state.scores, player)) {
              match.state.scores[resolved] = match.state.scores[player];
              delete match.state.scores[player];
            }
            if (match.state?.turn === player) match.state.turn = resolved;
            if (Array.isArray(match.state?.players)) {
              match.state.players = match.state.players.map(value => value === player ? resolved : value);
            }
            if (Array.isArray(match.state?.moves)) {
              for (const move of match.state.moves) if (move.player === player) move.player = resolved;
            }
            dirty = true;
          }
        }
      }
    }
    for (const [id, challenge] of Object.entries(sessions.challenges)) {
      if (!challenge || challenge.expiresAt <= now) { delete sessions.challenges[id]; dirty = true; }
    }
    for (const match of Object.values(sessions.matches)) {
      const lastActivityAt = Number(match.updatedAt || match.createdAt);
      if (match.status === 'active' && (!Number.isFinite(lastActivityAt) || lastActivityAt <= 0 || lastActivityAt > now || now - lastActivityAt > 48 * 60 * 60 * 1000)) {
        match.status = 'finished'; match.result = 'inactive-timeout'; match.endedAt = now; dirty = true;
      }
    }
    const save = async () => {
      if (!await store.saveSettingVerified(chatId, STATE_KEY, sessions)) throw new Error('Scrabble state could not be saved.');
    };
    if (dirty) await save();
    const activeMatch = matchForPlayer(sessions, senderIdentities);
    const playerId = activeMatch ? activeMatch.players.find(player => isSamePlayer(player, senderIdentities)) : senderId;

    if (['help', ''].includes(action)) return send(helpText(context.config?.prefix || '.'));
    if (action === 'resume') {
      if (!activeMatch) return send('No saved Scrabble match is available for you to resume.');
      await save();
      await sendRacks(sock, activeMatch, chatId);
      return send('▶️ *SCRABBLE MATCH ' + activeMatch.id + ' RESUMED*\n\n' +
        boardMessage(activeMatch) + '\n\nYour board, scores and rack have been restored.',
        { mentions: activeMatch.players });
    }
    if (action === 'rack') {
      if (!activeMatch) return send('You are not in an active Scrabble match.');
      return send('For privacy, retrieve your rack in a direct message:\n.scrabble rack ' + chatId);
    }
    if (action === 'challenge' || (!['accept', 'yes', 'play', 'board', 'status', 'rack', 'pass', 'exchange', 'resign', 'resume'].includes(action) && mentionsIn(message).length)) {
      if (!access.ok) return send(access.msg);
      if (activeMatch) return send('Finish or resign your current Scrabble match before challenging someone else.');
      const invitees = [...new Set(await Promise.all(mentionsIn(message).slice(0, 3).map(id => resolveGameIdentity(sock, chatId, id))))].filter(id => id && id !== senderId);
      if (!invitees.length || invitees.length !== mentionsIn(message).length || mentionsIn(message).length > 3) {
        return send('Mention 1–3 opponents to create a 2–4 player match: *.scrabble @player [@player2 @player3]*.');
      }
      if (invitees.some(target => matchForPlayer(sessions, [target]))) return send('At least one invited player is already in an active Scrabble match.');
      const id = makeId();
      sessions.challenges[id] = { id, from: senderId, to: invitees[0], invited: invitees, accepted: [], createdAt: now, expiresAt: now + 5 * 60 * 1000 };
      await save();
      return send('🎯 *SCRABBLE LOBBY ' + id + '*\n' + mention(senderId) + ' invited ' + invitees.map(mention).join(', ') + '.\nEach invited player must accept with *.scrabble accept ' + id + '* within five minutes.\nMatch starts when everyone accepts.', { mentions: [senderId, ...invitees] });
    }
    if (action === 'accept') {
      if (!access.ok) return send(access.msg);
      if (activeMatch) return send('You are already in an active Scrabble match.');
      const challenge = args[1]
        ? sessions.challenges[String(args[1]).toUpperCase()]
        : Object.values(sessions.challenges).find(item => (item.invited || [item.to]).some(id => isSamePlayer(id, senderIdentities)) && item.expiresAt > now);
      const invited = challenge?.invited || (challenge?.to ? [challenge.to] : []);
      const acceptedPlayer = invited.find(id => isSamePlayer(id, senderIdentities));
      if (!challenge || !acceptedPlayer || challenge.expiresAt <= now) return send('No pending Scrabble invitation addressed to you.');
      if (matchForPlayer(sessions, [challenge.from])) return send('The challenger is already playing another match.');
      if (invited.some(id => matchForPlayer(sessions, [id]))) return send('An invited player has joined another match. The lobby cannot start; create a fresh challenge.');
      challenge.accepted = [...new Set([...(challenge.accepted || []), acceptedPlayer])];
      const players = [challenge.from, ...invited];
      if (challenge.accepted.length < invited.length) {
        await save();
        const waiting = invited.filter(id => !challenge.accepted.includes(id));
        return send('✅ ' + mention(acceptedPlayer) + ' accepted Scrabble lobby *' + challenge.id + '* (' + challenge.accepted.length + '/' + invited.length + ').\nWaiting for: ' + waiting.map(mention).join(', '), { mentions: [acceptedPlayer, ...waiting] });
      }
      delete sessions.challenges[challenge.id];
      const id = makeId();
      const state = createScrabbleGame(players);
      const match = { id, status: 'active', players, state, createdAt: now, updatedAt: now };
      sessions.matches[id] = match;
      await save();
      await sendRacks(sock, match, chatId);
      return send('🔤 *SCRABBLE MATCH ' + id + ' STARTED*\n\n' +
        players.map(mention).join(' · ') +
        '\n\n' + scoreText(state) +
        '\n\nA private rack has been sent to each player. First word must cover H8. ' +
        'Play with *.scrabble play H8 H WORD* or *.scrabble play H8 V WORD*.\n\n' +
        'Use *.scrabble board*, *.scrabble rack*, *.scrabble pass*, *.scrabble exchange ABC* or *.scrabble resign*.',
        { mentions: match.players });
    }
    if (action === 'status' || action === 'board') {
      if (!activeMatch) return send('You are not in an active Scrabble match. Start with *.scrabble @player*.');
      return send(action === 'board' ? boardMessage(activeMatch) :
        '🔤 *SCRABBLE STATUS · ' + activeMatch.id + '*\n\n' + scoreText(activeMatch.state) +
        '\n\nTurn: ' + mention(activeMatch.state.turn) +
        '\nTiles remaining: ' + activeMatch.state.bag.length +
        '\nMoves played: ' + activeMatch.state.moves.length, { mentions: activeMatch.players });
    }
    if (action === 'resign') {
      if (!activeMatch) return send('You are not in an active Scrabble match.');
      const remainingPlayers = activeMatch.players.filter(player => player !== playerId);
      const bestScore = Math.max(...remainingPlayers.map(player => Number(activeMatch.state.scores[player]) || 0));
      const winners = remainingPlayers.filter(player => Number(activeMatch.state.scores[player]) === bestScore);
      const winner = winners.length === 1 ? winners[0] : null;
      activeMatch.status = 'finished';
      activeMatch.state.status = 'finished';
      activeMatch.state.winner = winner;
      activeMatch.state.winners = winners;
      activeMatch.state.endedAt = now;
      activeMatch.result = 'resignation';
      activeMatch.endedAt = now;
      await save();
      return send('🏳️ ' + mention(playerId) + ' resigned. ' + (winner ? mention(winner) + ' wins Scrabble match ' + activeMatch.id : 'The remaining players are tied after the resignation.') + '\n\n' + scoreText(activeMatch.state), { mentions: activeMatch.players });
    }
    if (!activeMatch) return send('You are not in an active Scrabble match. Start with *.scrabble @player*.');
    if (!access.ok) return send(access.msg);
    if (activeMatch.state.turn !== playerId) return send('It is not your turn. ' + mention(activeMatch.state.turn) + ' plays next.', { mentions: [activeMatch.state.turn] });

    if (action === 'play') {
      const result = makeScrabblePlay(activeMatch.state, playerId, args[1], args[2], args[3]);
      if (!result.ok) {
        const penalty = applyScrabbleInvalidAttempt(activeMatch.state, playerId);
        activeMatch.state = penalty.state;
        if (penalty.passed) {
          activeMatch.updatedAt = Date.now();
          if (activeMatch.state.status === 'finished') {
            activeMatch.status = 'finished';
            activeMatch.endedAt = Date.now();
            activeMatch.result = 'three-strike-passes';
          }
          await save();
          return send('⛔ *THREE INVALID PLAYS*\n' + mention(playerId) + ' has used all 3 attempts. Turn passed to ' + mention(penalty.opponent) + ', who receives *+1 bonus point*.\n\n' + scoreText(activeMatch.state) + '\n\n' + (activeMatch.status === 'finished' ? 'Match complete.' : 'Next turn: ' + mention(activeMatch.state.turn)), { mentions: activeMatch.players });
        }
        await save();
        return send('❌ ' + result.error + '\n\nInvalid attempts: *' + penalty.attempts + '/3*. ' + (3 - penalty.attempts) + ' attempt(s) left before your turn is passed.');
      }
      activeMatch.state = result.state;
      activeMatch.state.invalidAttempts = activeMatch.state.invalidAttempts || {};
      activeMatch.state.invalidAttempts[playerId] = 0;
      activeMatch.updatedAt = Date.now();
      if (activeMatch.state.status === 'finished') {
        activeMatch.status = 'finished';
        activeMatch.endedAt = Date.now();
        activeMatch.result = 'tiles-exhausted';
      }
      await save();
      await sendRacks(sock, activeMatch, chatId);
      if (activeMatch.status === 'finished') {
        return send('🏁 *SCRABBLE MATCH COMPLETE*\n\n' + scoreText(activeMatch.state) +
          '\n\nWinner: ' + (activeMatch.state.winner ? mention(activeMatch.state.winner) : (activeMatch.state.winners?.length ? activeMatch.state.winners.map(mention).join(', ') + ' (tie)' : 'Draw')) +
          '\nLast play: ' + result.words.join(', ') + ' · +' + result.points + ' pts',
          { mentions: activeMatch.players });
      }
      return send('✅ *' + result.words.join(' + ') + '* · +' + result.points + ' pts\n\n' +
        scoreText(activeMatch.state) + '\n\nNext turn: ' + mention(activeMatch.state.turn) +
        '\nUse *.scrabble board* to view the board.', { mentions: activeMatch.players });
    }
    if (action === 'pass') {
      const result = passScrabbleTurn(activeMatch.state, playerId);
      activeMatch.state = result.state;
      activeMatch.state.invalidAttempts = activeMatch.state.invalidAttempts || {};
      activeMatch.state.invalidAttempts[playerId] = 0;
      activeMatch.updatedAt = Date.now();
      if (activeMatch.state.status === 'finished') {
        activeMatch.status = 'finished'; activeMatch.endedAt = Date.now(); activeMatch.result = 'passes';
      }
      await save();
      if (activeMatch.status === 'finished') return send('🏁 *SCRABBLE MATCH COMPLETE — ' + (activeMatch.players.length * 3) + ' CONSECUTIVE PASSES*\n\n' + scoreText(activeMatch.state) +
        '\n\nWinner: ' + (activeMatch.state.winner ? mention(activeMatch.state.winner) : (activeMatch.state.winners?.length ? activeMatch.state.winners.map(mention).join(', ') + ' (tie)' : 'Draw')), { mentions: activeMatch.players });
      return send('⏭️ Turn passed.\n\n' + scoreText(activeMatch.state) + '\nNext turn: ' + mention(activeMatch.state.turn), { mentions: activeMatch.players });
    }
    if (action === 'exchange') {
      const result = exchangeScrabbleTiles(activeMatch.state, playerId, args[1]);
      if (!result.ok) return send('❌ ' + result.error);
      activeMatch.state = result.state;
      activeMatch.state.invalidAttempts = activeMatch.state.invalidAttempts || {};
      activeMatch.state.invalidAttempts[playerId] = 0;
      activeMatch.updatedAt = Date.now();
      await save();
      await sendRacks(sock, activeMatch, chatId);
      return send('🔄 Tiles exchanged. Your turn is over.\n\n' + scoreText(activeMatch.state) +
        '\nNext turn: ' + mention(activeMatch.state.turn), { mentions: activeMatch.players });
    }
    return send('Unknown Scrabble action. Use *.scrabble help*.');
    } finally {
      release();
      if (scrabbleSessionQueues.get(queueKey) === tail) scrabbleSessionQueues.delete(queueKey);
    }
  }
};
