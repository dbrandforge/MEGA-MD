import { measureSlowOperation } from './diagnosticTiming.js';

function stripDevice(jid) { return String(jid || '').replace(/:\d+(?=@)/, ''); }
export function normalizeWhatsAppJid(jid) { const value = stripDevice(jid).trim(); if (!value) return ''; return value.includes('@') ? value : value + '@s.whatsapp.net'; }

const LID_PHONE_CACHE_TTL_MS = 10 * 60 * 1000;
const LID_PHONE_MISS_TTL_MS = 5000;
const LID_PHONE_CACHE_MAX = 4096;
const lidPhoneCaches = new WeakMap();

function getLidPhoneCache(sock) {
  let cache = lidPhoneCaches.get(sock);
  if (!cache) {
    cache = { values: new Map(), pending: new Map() };
    lidPhoneCaches.set(sock, cache);
  }
  return cache;
}

/**
 * Resolve a WhatsApp LID once per socket and reuse the canonical PN mapping.
 * Successful mappings live for ten minutes; unresolved mappings are briefly
 * cached to prevent a burst of identical Signal-store reads.
 */
export async function resolveLidToPn(sock, jid) {
  const lid = normalizeWhatsAppJid(jid);
  if (!sock || !lid.endsWith('@lid')) return null;
  const cache = getLidPhoneCache(sock);
  const now = Date.now();
  const cached = cache.values.get(lid);
  if (cached && cached.expiresAt > now) return cached.value;
  if (cached) cache.values.delete(lid);
  if (cache.pending.has(lid)) return cache.pending.get(lid);

  const pending = (async () => {
    let value = null;
    try {
      const mapped = await measureSlowOperation('whatsapp.lid_to_pn', () =>
        sock.signalRepository?.lidMapping?.getPNForLID?.(lid)
      );
      if (typeof mapped === 'string' && mapped.endsWith('@s.whatsapp.net')) {
        value = normalizeWhatsAppJid(mapped);
      }
    } catch {}
    cache.values.set(lid, {
      value,
      expiresAt: Date.now() + (value ? LID_PHONE_CACHE_TTL_MS : LID_PHONE_MISS_TTL_MS)
    });
    while (cache.values.size > LID_PHONE_CACHE_MAX) {
      cache.values.delete(cache.values.keys().next().value);
    }
    return value;
  })();
  cache.pending.set(lid, pending);
  try { return await pending; }
  finally { cache.pending.delete(lid); }
}

export function invalidateWhatsAppIdentityCache(sock, jid) {
  if (!sock || !jid) return;
  const cache = lidPhoneCaches.get(sock);
  if (cache) {
    const lid = normalizeWhatsAppJid(jid);
    cache.values.delete(lid);
    cache.pending.delete(lid);
  }
}

export async function getWhatsAppIdentity(sock, jid) {
  const original = normalizeWhatsAppJid(jid);
  if (!original) return { canonical: '', aliases: [] };
  const aliases = new Set();
  const mapping = sock?.signalRepository?.lidMapping;
  let canonical = original;
  let mappedAlias = '';
  try {
    if (original.endsWith('@lid')) {
      const pn = await resolveLidToPn(sock, original);
      if (typeof pn === 'string' && pn.endsWith('@s.whatsapp.net')) { canonical = normalizeWhatsAppJid(pn); mappedAlias = original; }
    } else if (original.endsWith('@s.whatsapp.net')) {
      const lid = await measureSlowOperation('whatsapp.pn_to_lid', () => mapping?.getLIDForPN?.(original));
      if (typeof lid === 'string' && lid.endsWith('@lid')) mappedAlias = normalizeWhatsAppJid(lid);
    }
  } catch {}
  aliases.add(canonical);
  if (canonical.endsWith('@s.whatsapp.net')) aliases.add(canonical.split('@')[0]);
  aliases.add(original);
  if (mappedAlias) aliases.add(mappedAlias);
  for (const alias of [...aliases]) { const bare = alias.split('@')[0]; if (bare) aliases.add(bare); }
  return { canonical, aliases: [...aliases] };
}
export async function canonicalWhatsAppUserId(sock, jid) { return (await getWhatsAppIdentity(sock, jid)).canonical; }
export async function sameWhatsAppUser(sock, left, right) { if (!left || !right) return false; const [a,b] = await Promise.all([getWhatsAppIdentity(sock,left),getWhatsAppIdentity(sock,right)]); return Boolean(a.canonical && b.canonical && (a.canonical === b.canonical || a.aliases.some(alias => b.aliases.includes(alias)))); }
