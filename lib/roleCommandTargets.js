import { getCachedGroupMetadata } from './isOwner.js';

export async function getRoleCommandTargets(sock, chatId, message) {
    const contextInfo = message?.message?.extendedTextMessage?.contextInfo || {};
    const mentioned = Array.isArray(contextInfo.mentionedJid) ? contextInfo.mentionedJid : [];
    const targets = mentioned.length ? mentioned : (contextInfo.participant ? [contextInfo.participant] : []);
    if (!targets.length) return [];
    const expanded = [...targets];
    if (String(chatId || '').endsWith('@g.us')) {
        try {
            const metadata = await getCachedGroupMetadata(sock, chatId);
            for (const target of targets) {
                const clean = value => String(value || '').split(':')[0].split('@')[0];
                const participant = (metadata.participants || []).find(item =>
                    [item.id, item.lid, item.phoneNumber].some(value =>
                        value && (value === target || clean(value) === clean(target))
                    )
                );
                if (participant?.id) expanded.push(participant.id);
                if (participant?.lid) expanded.push(participant.lid);
                if (participant?.phoneNumber) expanded.push(participant.phoneNumber);
            }
        } catch {}
    }
    return [...new Set(expanded.filter(Boolean))];
}
