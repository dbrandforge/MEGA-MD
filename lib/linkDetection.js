import { parse as parseDomain } from 'tldts';

const LINK_CANDIDATE_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![a-z0-9_@.-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}(?::\d{1,5})?(?:[/?#][^\s<>"']*)?/gi;
const TRAILING_PUNCTUATION = /[),.!?;:'"}\]]+$/g;

function cleanCandidate(candidate) {
  return String(candidate || '').replace(TRAILING_PUNCTUATION, '');
}

function hasValidPublicDomain(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host || host.includes('..')) return false;

  const result = parseDomain(host, { allowPrivateDomains: true });
  return Boolean(result?.domain && result?.publicSuffix && (result.isIcann || result.isPrivate));
}

/**
 * Return the kind of link found in a message, or null when the text is not a link.
 * Bare domains are accepted only when their suffix exists in the public suffix data.
 * This prevents ordinary dotted phrases such as "All.of" and "friend.enemy"
 * from triggering anti-link moderation.
 */
export function detectLinkType(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  const text = value.trim();

  if (/\bchat\.whatsapp\.com\/[a-z0-9_-]{20,}/i.test(text)) {
    return 'WhatsApp Group';
  }
  if (/\b(?:whatsapp\.com\/channel|wa\.me\/channel)\/[a-z0-9_-]{8,}/i.test(text)) {
    return 'WhatsApp Channel';
  }
  if (/\b(?:t\.me|telegram\.me)\/[a-z0-9_]{1,}/i.test(text)) {
    return 'Telegram';
  }

  const candidates = text.match(LINK_CANDIDATE_PATTERN) || [];
  for (const rawCandidate of candidates) {
    const candidate = cleanCandidate(rawCandidate);
    if (!candidate) continue;

    const explicitScheme = /^https?:\/\//i.test(candidate);
    const normalized = explicitScheme
      ? candidate
      : 'https://' + candidate.replace(/^www\./i, '');

    let parsed;
    try {
      parsed = new URL(normalized);
    } catch {
      continue;
    }

    if (!parsed.hostname) continue;
    if (explicitScheme) return 'Link';
    const wwwPrefixed = /^www\./i.test(candidate);
    const hasUrlPathOrQuery = /[/?#]/.test(candidate.replace(/^www\./i, ''));
    const registrableDomain = parseDomain(parsed.hostname, { allowPrivateDomains: true }).domain || parsed.hostname;
    const registrableLabel = registrableDomain.split('.')[0] || '';
    // A two-character bare token such as "ui.mc" is common dotted prose.
    // Require an explicit URL marker or a path/query for short bare host labels.
    if (!wwwPrefixed && !hasUrlPathOrQuery && registrableLabel.length < 3) continue;
    if (hasValidPublicDomain(parsed.hostname)) return 'Link';
  }

  return null;
}

export default detectLinkType;
