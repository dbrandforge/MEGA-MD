import store from './lightweight_store.js';
import { PRIMARY_FEATURE_GROUP, LEGACY_MATURED_MIND_GROUP } from './featureGroups.js';
import { isMaturedMindedPackageEnabled } from './groupFeatureProfile.js';

const cache = new Map();
const CACHE_TTL_MS = 30_000;

export function invalidateGroupFeatureAccessCache(chatId) {
  if (chatId) cache.delete(chatId);
}

/**
 * The original Matured Minded Room group always owns its bespoke lifecycle.
 * Additional groups receive those features only when the exclusive package
 * is explicitly enabled in their persisted Forge Guard profile.
 */
export async function hasMaturedMindedFeatures(chatId) {
  if (chatId === PRIMARY_FEATURE_GROUP) return true;
  if (chatId === LEGACY_MATURED_MIND_GROUP) return false;
  if (!chatId?.endsWith('@g.us')) return false;
  const cached = cache.get(chatId);
  if (cached && cached.expiresAt > Date.now()) return cached.enabled;
  const result = await store.getSettingResult(chatId, 'forgeGuardGroupProfile');
  if (!result?.ok) {
    console.error('[GROUP FEATURES] Could not read Matured Minded package state; refusing to cache a default.');
    throw new Error('Group feature profile could not be read.');
  }
  const profile = result.found ? result.value : null;
  const enabled = isMaturedMindedPackageEnabled(chatId, profile, PRIMARY_FEATURE_GROUP);
  cache.set(chatId, { enabled, expiresAt: Date.now() + CACHE_TTL_MS });
  return enabled;
}
