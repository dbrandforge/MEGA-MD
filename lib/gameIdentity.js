import { getCachedGroupMetadata } from './isOwner.js';

const clean = value => String(value || '').split(':')[0].toLowerCase();

export async function resolveGameIdentity(sock, chatId, identity) {
    const raw = String(identity || '');
    if (!raw || !String(chatId || '').endsWith('@g.us')) return raw;
    try {
        const metadata = await getCachedGroupMetadata(sock, chatId);
        const participant = (metadata.participants || []).find(item =>
            [item.id, item.lid, item.phoneNumber].some(alias =>
                alias && (clean(alias) === clean(raw) || String(alias) === raw)
            )
        );
        return participant?.phoneNumber || participant?.id || raw;
    } catch {
        return raw;
    }
}
