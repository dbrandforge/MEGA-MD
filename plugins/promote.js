import { addRestrictedAdmin, removeRestrictedAdmin } from '../lib/restrictedAdmins.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';

async function handlePromotionEvent(sock, groupId, participants, author) {
    try {
        if (!Array.isArray(participants) || participants.length === 0) {
            return;
        }
        const promotedUsernames = await Promise.all(participants.map(async (jid) => {
            const jidString = typeof jid === 'string' ? jid : (jid.id || jid.toString());
            return `@${jidString.split('@')[0]} `;
        }));
        let promotedBy;
        const mentionList = participants.map(jid => {
            return typeof jid === 'string' ? jid : (jid.id || jid.toString());
        });
        if (author && author.length > 0) {
            const authorJid = typeof author === 'string' ? author : (author.id || author.toString());
            promotedBy = `@${authorJid.split('@')[0]}`;
            mentionList.push(authorJid);
        }
        else {
            promotedBy = 'System';
        }
        const promotionMessage = `*『 GROUP PROMOTION 』*\n\n` +
            `👥 *Promoted User${participants.length > 1 ? 's' : ''}:*\n` +
            `${promotedUsernames.map(name => `• ${name}`).join('\n')}\n\n` +
            `👑 *Promoted By:* ${promotedBy}\n\n` +
            `📅 *Date:* ${new Date().toLocaleString()}`;
        await sock.sendMessage(groupId, {
            text: promotionMessage,
            mentions: mentionList
        });
    }
    catch (error) {
        console.error('Error handling promotion event:', error);
    }
}
export default {
    command: 'promote',
    aliases: ['admin'],
    category: 'admin',
    description: 'Promote user(s) to admin; use restricted to limit bot commands',
    usage: '.promote [restricted] @user or reply to message',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const { chatId, channelInfo } = context;
        let userToPromote = [];
        const mentionedJids = message.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (mentionedJids && mentionedJids.length > 0) {
            userToPromote = mentionedJids;
        }
        else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
            userToPromote = [message.message.extendedTextMessage.contextInfo.participant];
        }
        if (userToPromote.length === 0) {
            await sock.sendMessage(chatId, {
                text: 'Please mention the user or reply to their message to promote!',
                ...channelInfo
            }, { quoted: message });
            return;
        }
        const restricted = String(args?.[0] || '').toLowerCase() === 'restricted';
        let restrictedRoleAdded = false;
        try {
            if (restricted) {
                const identifiers = [...userToPromote];
                try {
                    const metadata = await getCachedGroupMetadata(sock, chatId);
                    for (const target of userToPromote) {
                        const participant = (metadata.participants || []).find(item =>
                            item.id === target || item.lid === target
                        );
                        if (participant?.id) identifiers.push(participant.id);
                        if (participant?.lid) identifiers.push(participant.lid);
                    }
                } catch (metadataError) {
                    // Mentioned JIDs remain valid identifiers when metadata is temporarily unavailable.
                }
                const result = await addRestrictedAdmin(chatId, identifiers);
                restrictedRoleAdded = result.added;
            }
            await sock.groupParticipantsUpdate(chatId, userToPromote, "promote");
            if (!restricted) {
                await removeRestrictedAdmin(chatId, userToPromote);
            }
            const usernames = await Promise.all(userToPromote.map(async (jid) => {
                return `@${jid.split('@')[0]}`;
            }));
            const promoterJid = sock.user.id;
            const promotionMessage = `*『 GROUP PROMOTION 』*\n\n` +
                `👥 *Promoted User${userToPromote.length > 1 ? 's' : ''}:*\n` +
                `${usernames.map(name => `• ${name}`).join('\n')}\n\n` +
                `👑 *Promoted By:* @${promoterJid.split('@')[0]}\n\n` +
                (restricted ? `🔒 *Bot Access:* Restricted — games and chatbot only\n\n` : '') +
                `📅 *Date:* ${new Date().toLocaleString()}`;
            await sock.sendMessage(chatId, {
                text: promotionMessage,
                mentions: [...userToPromote, promoterJid],
                ...channelInfo
            });
        }
        catch (error) {
            if (restricted && restrictedRoleAdded) {
                await removeRestrictedAdmin(chatId, userToPromote).catch(() => {});
            }
            console.error('Error in promote command:', error);
            await sock.sendMessage(chatId, {
                text: 'Failed to promote user(s)!',
                ...channelInfo
            }, { quoted: message });
        }
    },
    handlePromotionEvent
};
