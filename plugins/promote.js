import { addRestrictedAdmin, removeRestrictedAdmin, expandRestrictedAdminIdentifiers } from '../lib/restrictedAdmins.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';
import { isRootCreator, isCreatorAccount } from '../lib/creatorRegistry.js';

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
        if (restricted && !context.senderIsCreatorAccount && !context.senderIsRootCreator && !message.key.fromMe && !isCreatorAccount(context.senderId)) {
            return sock.sendMessage(chatId, {
                text: '⛔ Only a creator can assign restricted-admin access.'
            }, { quoted: message });
        }
        let restrictedRoleAdded = false;
        let restrictedIdentifiers = userToPromote;
        let whatsappPromotionCompleted = false;
        try {
            const identifiers = await expandRestrictedAdminIdentifiers(sock, chatId, userToPromote);
            restrictedIdentifiers = identifiers;
            if (restricted) {
                const result = await addRestrictedAdmin(chatId, identifiers);
                restrictedRoleAdded = result.added;
            }
            await sock.groupParticipantsUpdate(chatId, userToPromote, "promote");
            whatsappPromotionCompleted = true;
            // Remove the restriction only after WhatsApp confirms promotion.
            // If the API call fails, the member must remain restricted.
            if (!restricted) {
                await removeRestrictedAdmin(chatId, identifiers);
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
            if (restricted && restrictedRoleAdded && !whatsappPromotionCompleted) {
                await removeRestrictedAdmin(chatId, restrictedIdentifiers).catch(() => {});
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
