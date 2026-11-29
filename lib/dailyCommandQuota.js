import store from './lightweight_store.js';

const SETTING_KEY = 'forgeDailyCommandQuota';
const FLUSH_INTERVAL_MS = 10_000;
const MAX_LIMIT = 1000;
const DEFAULT_LIMITS = Object.freeze({
    echo: Object.freeze({ member: 3, restrictedCreator: 5 }),
    image: Object.freeze({ member: 2, restrictedCreator: 2 })
});
const COMMAND_QUOTAS = new Map([
    ['echo', 'echo'],
    ['dalle', 'image'], ['aiimage', 'image'], ['drawdalle', 'image'],
    ['flux', 'image'], ['drawflux', 'image'], ['diffusion', 'image'], ['drawdiffusion', 'image'], ['d', 'image'], ['image', 'image'], ['imagine', 'image']
]);
let state = null;
let loadPromise = null;
let flushTimer = null;
let writeQueue = Promise.resolve();
let stateVersion = 0;
let persistedVersion = 0;
function markDirty() { stateVersion++; }

function lagosDay(now = Date.now()) { return new Date(now + 60 * 60 * 1000).toISOString().slice(0, 10); }
function normalizeUserId(value) { return String(value || 'unknown').split(':')[0].trim(); }
function normalizeQuotaCommand(command, aliases = []) {
    const names = [command, ...(Array.isArray(aliases) ? aliases : [])].map(value => String(value || '').toLowerCase().trim());
    for (const name of names) if (COMMAND_QUOTAS.has(name)) return COMMAND_QUOTAS.get(name);
    return null;
}
function freshState(day = lagosDay()) { return { day, counts: {}, globalLimits: {} }; }
async function initialize() {
    if (state) return state;
    if (loadPromise) return loadPromise;
    loadPromise = (async () => {
        const read = await store.getSettingResult('global', SETTING_KEY);
        if (!read?.ok) throw new Error('Daily command quota could not be read; command execution is paused until storage recovers.');
        const saved = read.found ? read.value : null;
        const today = lagosDay();
        state = saved?.day === today && saved && typeof saved === 'object'
            ? { day: today, counts: saved.counts && typeof saved.counts === 'object' ? saved.counts : {}, globalLimits: saved.globalLimits && typeof saved.globalLimits === 'object' ? saved.globalLimits : {} }
            : freshState(today);
        return state;
    })();
    try { return await loadPromise; } finally { loadPromise = null; }
}
function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
        flushTimer = null;
        flushDailyCommandQuota().catch(error => console.warn('[QUOTA] Counter persistence failed:', error?.message || 'unknown error'));
    }, FLUSH_INTERVAL_MS);
    flushTimer.unref?.();
}
export async function flushDailyCommandQuota() {
    await initialize();
    if (stateVersion <= persistedVersion) return true;
    const snapshot = JSON.parse(JSON.stringify(state));
    const version = stateVersion;
    const operation = writeQueue.then(() => store.saveSettingVerified('global', SETTING_KEY, snapshot));
    writeQueue = operation.catch(() => {});
    try {
        const saved = await operation;
        if (saved === false) throw new Error('setting write failed');
        persistedVersion = Math.max(persistedVersion, version);
        if (stateVersion > persistedVersion) scheduleFlush();
        return true;
    } catch {
        scheduleFlush();
        return false;
    }
}
function rotateDay(current) {
    const today = lagosDay();
    if (current.day !== today) { current.day = today; current.counts = {}; markDirty(); }
}
export function getDailyQuotaLimit(quota, role = 'member', globalLimits = {}) {
    const defaults = DEFAULT_LIMITS[quota];
    if (!defaults || role === 'rootCreator' || role === 'creator' || role === 'admin') return Infinity;
    if (role === 'restrictedAdmin') return 0;
    const base = Number(defaults[role] ?? defaults.member);
    const override = Number(globalLimits[quota]);
    return Number.isFinite(override) && override > 0 ? Math.min(MAX_LIMIT, Math.floor(override)) : base;
}
export async function consumeDailyCommandQuota({ command, aliases = [], senderId, role = 'member' }) {
    const quota = normalizeQuotaCommand(command, aliases);
    if (!quota) return { tracked: false, allowed: true, quota: null };
    const current = await initialize();
    rotateDay(current);
    const limit = getDailyQuotaLimit(quota, role, current.globalLimits);
    if (!Number.isFinite(limit)) return { tracked: true, allowed: true, quota, limit: null, remaining: null };
    const userId = normalizeUserId(senderId);
    if (!current.counts[userId] || typeof current.counts[userId] !== 'object') current.counts[userId] = {};
    const used = Math.max(0, Number(current.counts[userId][quota]) || 0);
    if (used >= limit) return { tracked: true, allowed: false, quota, limit, used, remaining: 0 };
    current.counts[userId][quota] = used + 1;
    markDirty();
    scheduleFlush();
    return { tracked: true, allowed: true, quota, limit, used: used + 1, remaining: Math.max(0, limit - used - 1) };
}
export async function setGlobalDailyQuotaLimit(quota, value) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_LIMITS, quota)) throw new Error('Supported quota commands: echo, image.');
    const current = await initialize();
    rotateDay(current);
    const previous = current.globalLimits[quota];
    if (value === null || value === 'off') delete current.globalLimits[quota];
    else {
        const limit = Number(value);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new Error('Limit must be a whole number between 1 and ' + MAX_LIMIT + '.');
        const minimumGlobalLimit = Math.max(...Object.values(DEFAULT_LIMITS[quota]));
        if (limit < minimumGlobalLimit) throw new Error('The global ' + quota + ' limit must be at least ' + minimumGlobalLimit + ' per day so it does not reduce any role default.');
        current.globalLimits[quota] = limit;
    }
    markDirty();
    const saved = await flushDailyCommandQuota();
    if (!saved) {
        if (previous === undefined) delete current.globalLimits[quota];
        else current.globalLimits[quota] = previous;
        markDirty();
        scheduleFlush();
        throw new Error('Quota setting could not be saved. The previous setting remains active.');
    }
    return current.globalLimits[quota] ?? null;
}
export async function getDailyQuotaConfiguration() {
    const current = await initialize();
    rotateDay(current);
    return { day: current.day, globalLimits: { ...current.globalLimits }, defaults: DEFAULT_LIMITS };
}
