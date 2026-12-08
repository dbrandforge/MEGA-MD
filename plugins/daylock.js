/**
 * Day-lock for scheduled group games and temporary admin bypasses.
 * Days use Africa/Lagos local time: Sunday=0 ... Saturday=6.
 */
import store from '../lib/lightweight_store.js';

const BYPASS_KEY = 'gameBypass';
const ACCESS_CACHE_TTL_MS = 1500;
const ACCESS_CACHE_MAX = 1000;
const accessCache = new Map();

export function invalidateGameAccessCache(chatId = null) {
  if (chatId) { accessCache.delete(chatId); return; }
  accessCache.clear();
}

async function getGameAccessSnapshot(chatId) {
  const cached = accessCache.get(chatId);
  if (cached && Date.now() - cached.at < ACCESS_CACHE_TTL_MS) {
    accessCache.delete(chatId); accessCache.set(chatId, cached);
    return cached.value;
  }
  const [globalLock, manualLocks, bypasses] = await Promise.all([
    store.getSettingOrThrow(chatId, GLOBAL_GAME_LOCK_KEY),
    store.getSettingOrThrow(chatId, MANUAL_LOCK_KEY),
    store.getSettingOrThrow(chatId, BYPASS_KEY)
  ]);
  const value = {
    globalLocked: globalLock?.locked === true,
    manualLocks: manualLocks && typeof manualLocks === 'object' ? manualLocks : {},
    bypasses: bypasses && typeof bypasses === 'object' ? bypasses : {}
  };
  accessCache.set(chatId, { at: Date.now(), value });
  while (accessCache.size > ACCESS_CACHE_MAX) accessCache.delete(accessCache.keys().next().value);
  return value;
}
const GAME_DAYS = { basket: [2], wcw: [3], pickyoursin: [4], hotseat: [5], anonymous: [6], tod: [0] };
const GAME_NAMES = {
  basket: "Devil's Basket",
  wcw: 'Women Crush Wednesday',
  hotseat: 'Hot Seat',
  pickyoursin: 'Pick Your Sin',
  anonymous: 'Anonymous Night',
  tod: 'Truth or Dare'
};
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VALID_GAMES = Object.keys(GAME_DAYS);

export function getLagosDay(date = new Date()) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Lagos', weekday: 'short' }).format(date);
  return ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 })[day];
}
async function getBypasses(chatId) {
  return (await store.getSettingOrThrow(chatId, BYPASS_KEY)) || {};
}
async function saveBypasses(chatId, data) {
  const saved = await store.saveSettingVerified(chatId, BYPASS_KEY, data);
  if (!saved) throw new Error('Game bypass state could not be persisted.');
  invalidateGameAccessCache(chatId);
}
const MANUAL_LOCK_KEY = 'manualGameLocks';
const GLOBAL_GAME_LOCK_KEY = 'allGamesLocked';
const MANUAL_GAMES = {
  math: 'Maths Arena',
  hangman: 'Hangman',
  wyr: 'Would You Rather',
  trivia: 'Trivia',
  tictactoe: 'Tic Tac Toe',
  basket: "Devil's Basket",
  wcw: 'Women Crush Wednesday',
  hotseat: 'Hot Seat',
  pickyoursin: 'Pick Your Sin',
  anonymous: 'Anonymous Night',
  tod: 'Truth or Dare',
  sudoku: 'Mini Sudoku',
  chess: 'Chess',
  checkers: 'Checkers',
  scrabble: 'Scrabble',
  identify: 'GUESS',
};

export function getManualLockableGames() {
  return { ...MANUAL_GAMES };
}
export async function getManualGameLocks(chatId) {
  return (await store.getSettingOrThrow(chatId, MANUAL_LOCK_KEY)) || {};
}
export async function getGlobalGameLock(chatId) {
  const state = await store.getSettingOrThrow(chatId, GLOBAL_GAME_LOCK_KEY);
  return state?.locked === true;
}
export async function setGlobalGameLock(chatId, locked) {
  const state = { locked: Boolean(locked), updatedAt: Date.now() };
  if (!await store.saveSettingVerified(chatId, GLOBAL_GAME_LOCK_KEY, state)) {
    throw new Error('Global game-lock state could not be persisted.');
  }
  invalidateGameAccessCache(chatId);
  return state;
}

export async function setManualGameLock(chatId, gameKey, locked) {
  if (!Object.hasOwn(MANUAL_GAMES, gameKey)) throw new Error('This game is not eligible for a manual lock.');
  const locks = await getManualGameLocks(chatId);
  if (locked) locks[gameKey] = { locked: true, updatedAt: Date.now() };
  else delete locks[gameKey];
  const saved = await store.saveSettingVerified(chatId, MANUAL_LOCK_KEY, locks);
  if (!saved) throw new Error('Manual game-lock state could not be persisted.');
  invalidateGameAccessCache(chatId);
  return locks;
}

export async function isGameAllowed(chatId, gameKey) {
  const snapshot = await getGameAccessSnapshot(chatId);
  if (snapshot.globalLocked) {
    return {
      ok: false,
      locked: true,
      globalLock: true,
      msg: '🔒 *All games are currently locked by an admin.*\\n\\nAn admin can reopen the games with *.gamelock off*.'
    };
  }
  if (snapshot.manualLocks[gameKey]?.locked) {
    return {
      ok: false,
      locked: true,
      msg: `🔒 *${MANUAL_GAMES[gameKey] || gameKey} is currently locked by an admin.*\\n\\nAn admin can unlock it with *.gamelock ${gameKey} off*.`
    };
  }

  const allowedDays = GAME_DAYS[gameKey];
  if (!allowedDays) return { ok: true };
  const bp = snapshot.bypasses[gameKey];
  if (bp && Number(bp.until) > Date.now()) return { ok: true, bypass: true };
  if (bp) {
    const bypasses = { ...snapshot.bypasses };
    delete bypasses[gameKey];
    await saveBypasses(chatId, bypasses);
  }
  if (allowedDays.includes(getLagosDay())) return { ok: true };
  const names = allowedDays.map(day => DAY_NAMES[day]).join('/');
  return {
    ok: false,
    msg: `⏳ *${GAME_NAMES[gameKey] || gameKey}* only runs on *${names}*.\\n\\nAsk an admin to bypass:\\n.bypass ${gameKey} 1h`
  };
}
function parseDuration(value) {
  const match = String(value || '').trim().match(/^(\d+)\s*(m|min|h|hour|hours)?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  return match[2]?.toLowerCase().startsWith('m') ? amount * 60_000 : amount * 3_600_000;
}
export default {
  command: 'bypass',
  aliases: ['gamebypass'],
  category: 'admin',
  description: 'Temporarily allow or restore the schedule for a day-locked game.',
  usage: '.bypass <game> <duration> | .bypass off <game> | .bypass <game> off',
  groupOnly: true,
  adminOnly: true,
  async handler(sock, message, args, context) {
    const { chatId, channelInfo } = context;
    let game = (args[0] || '').toLowerCase();
    let action = (args[1] || '').toLowerCase();

    // Accept both advertised forms: .bypass off <game> and .bypass <game> off.
    if (game === 'off') {
      game = action;
      action = 'off';
    }
    if (!VALID_GAMES.includes(game)) {
      return sock.sendMessage(chatId, {
        text: `*Day-lock bypass*\n\nGames: ${VALID_GAMES.join(' | ')}\n\nExamples:\n.bypass basket 2h\n.bypass wcw 30m\n.bypass off basket\n.bypass tod off`,
        ...channelInfo
      }, { quoted: message });
    }

    const bypasses = await getBypasses(chatId);
    if (action === 'off') {
      const existed = Boolean(bypasses[game]);
      delete bypasses[game];
      await saveBypasses(chatId, bypasses);
      return sock.sendMessage(chatId, {
        text: existed
          ? `✅ Bypass cleared for *${GAME_NAMES[game]}*. Its normal day-lock is active again.`
          : `ℹ️ No active bypass was set for *${GAME_NAMES[game]}*. Its normal schedule remains in force.`,
        ...channelInfo
      }, { quoted: message });
    }

    const ms = parseDuration(action || '1h');
    if (!ms) {
      return sock.sendMessage(chatId, { text: 'Invalid duration. Use a positive value such as *30m*, *2h* or *1h*.', ...channelInfo }, { quoted: message });
    }
    bypasses[game] = { until: Date.now() + ms, setAt: Date.now() };
    await saveBypasses(chatId, bypasses);
    const minutes = Math.round(ms / 60_000);
    return sock.sendMessage(chatId, {
      text: `✅ *${GAME_NAMES[game]}* unlocked for *${minutes} minutes*.\n\nThe normal day-lock returns automatically when the bypass expires.`,
      ...channelInfo
    }, { quoted: message });
  }
};
