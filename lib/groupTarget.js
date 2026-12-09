import { getPickYourSinMessageContext } from './pickYourSinResponse.js';

const PHONE_TOKEN_PATTERN = /^@?[+\d\s().-]+$/;

export function normalizePhoneNumberToken(token) {
    const raw = String(token || '').trim();
    if (!raw || !PHONE_TOKEN_PATTERN.test(raw)) return null;
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    // Accept Nigerian national formats as well as full international numbers.
    if (digits.length === 11 && digits.startsWith('0')) digits = '234' + digits.slice(1);
    else if (digits.length === 10) digits = '234' + digits;
    if (digits.length < 8 || digits.length > 15) return null;
    return digits;
}

export function extractPhoneNumbers(args = []) {
    const numbers = [];
    for (const token of Array.isArray(args) ? args : []) {
        const number = normalizePhoneNumberToken(token);
        if (number && !numbers.includes(number)) numbers.push(number);
    }
    return numbers;
}

export function extractGroupTargetJids(message, args = [], { multiple = false } = {}) {
    const context = getPickYourSinMessageContext(message);
    const mentions = [...new Set((context.mentionedJid || []).filter(Boolean))];
    const replied = context.participant || context.participantAlt || null;
    const phoneJids = extractPhoneNumbers(args).map(number => number + '@s.whatsapp.net');
    const targets = [...new Set([...mentions, ...phoneJids])];
    if (targets.length === 0 && replied) targets.push(replied);
    return multiple ? targets : (targets[0] || null);
}
