import { removeRestrictedAdmin, expandRestrictedAdminIdentifiers } from '../lib/restrictedAdmins.js';
import { isRootCreator, isCreatorAccount } from '../lib/creatorRegistry.js';
import { isRestrictedAdmin } from '../lib/restrictedAdmins.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';

async function handleDemotionEvent(sock, groupId, participants, author) {
    try {
        if (!Array.isArray(participants) || participants.length === 0) {
            return;
        }
        const demotedIds = participants.map(participant =>
            typeof participant === 'string' ? participant : (participant.id || participant.toString())
        );
        await removeRestrictedAdmin(groupId, await expandRestrictedAdminIdentifiers(sock, groupId, demotedIds));
        await new Promise(resolve => setTimeout(resolve, 1000));
        const demotedUsernames = await Promise.all(participants.map(async (jid) => {
            const jidString = typeof jid === 'string' ? jid : (jid.id || jid.toString());
            return `@${jidString.split('@')[0]}`;
        }));
        let demotedBy;
        const mentionList = participants.map(jid => {
            return typeof jid === 'string' ? jid : (jid.id || jid.toString());
        });
        if (author && author.length > 0) {
            const authorJid = typeof author === 'string' ? author : (author.id || author.toString());
            demotedBy = `@${authorJid.split('@')[0]}`;
            mentionList.push(authorJid);
        }
        else {
            demotedBy = 'System';
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
        const demotionMessage = `*『 GROUP DEMOTION 』*\n\n` +
            `👤 *Demoted User${participants.length > 1 ? 's' : ''}:*\n` +
            `${demotedUsernames.map(name => `• ${name}`).join('\n')}\n\n` +
            `👑 *Demoted By:* ${demotedBy}\n\n` +
            `📅 *Date:* ${new Date().toLocaleString()}`;
        await sock.sendMessage(groupId, {
            text: demotionMessage,
            mentions: mentionList
        });
    }
    catch (error) {
        console.error('Error handling demotion event:', error);
        if (error.data === 429) {
            await new Promise(resolve => setTimeout(resolve, 2000));
        }
    }
}
export default {
    command: 'demote',
    aliases: ['dmt', 'removeadmin'],
    category: 'admin',
    description: 'Demote user(s) from admin to member',
    usage: '.demote @user or reply to message',
    groupOnly: true,
    adminOnly: true,
    rootOnly: false,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const isBotAdmin = context.isBotAdmin;
        if (!context.isRestrictedCreator && !context.senderIsCreatorAccount && !context.senderIsRootCreator && !message.key.fromMe && !isCreatorAccount(context.senderId)) {
            return sock.sendMessage(chatId, {
                text: '⛔ Only a creator can demote WhatsApp group admins.'
            }, { quoted: message });
        }
        if (!isBotAdmin) {
            await sock.sendMessage(chatId, {
                text: '❌ *Please make the bot an admin first*'
            }, { quoted: message });
            return;
        }
        let userToDemote = [];
        const mentionedJids = message.message?.extendedTextMessage?.contextInfo?.mentionedJid;
        if (mentionedJids && mentionedJids.length > 0) {
            userToDemote = mentionedJids;
        }
        else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
            userToDemote = [message.message.extendedTextMessage.contextInfo.participant];
        }
        if (userToDemote.length === 0) {
            await sock.sendMessage(chatId, {
                text: '❌ *Please mention a user or reply to their message*\n\nUsage: `.demote @user` or reply with `.demote`'
            }, { quoted: message });
            return;
        }
        try {
            const metadata = await getCachedGroupMetadata(sock, chatId);
            const clean = value => String(value || '').split(':')[0].split('@')[0];
            const targets = userToDemote.map(target => {
                const participant = (metadata.participants || []).find(item =>
                    [item.id, item.lid, item.phoneNumber].some(value =>
                        value && (value === target || clean(value) === clean(target))
                    )
                );
                return [target, participant?.id, participant?.lid, participant?.phoneNumber].filter(Boolean);
            });
            if (targets.some(identities => identities.some(isRootCreator))) {
                await sock.sendMessage(chatId, {
                    text: '🛡️ Protected root creators cannot be demoted.'
                }, { quoted: message });
                return;
            }
            if (context.isRestrictedCreator) {
                const protectedCreatorTarget = targets.some(identities => identities.some(isCreatorAccount));
                const restrictedTargets = await Promise.all(userToDemote.map(target => isRestrictedAdmin(chatId, target, sock)));
                if (protectedCreatorTarget || restrictedTargets.some(value => !value)) {
                    await sock.sendMessage(chatId, {
                        text: '⛔ Restricted Creators can demote Restricted Admins only; unrestricted Admins and Creator accounts are protected.'
                    }, { quoted: message });
                    return;
                }
            }
            await new Promise(resolve => setTimeout(resolve, 1000));
            await sock.groupParticipantsUpdate(chatId, userToDemote, "demote");
            await removeRestrictedAdmin(chatId, await expandRestrictedAdminIdentifiers(sock, chatId, userToDemote));
            const usernames = await Promise.all(userToDemote.map(async (jid) => {
                return `@${jid.split('@')[0]}`;
            }));
            await new Promise(resolve => setTimeout(resolve, 1000));
            const demotionMessage = `*『 GROUP DEMOTION 』*\n\n` +
                `👤 *Demoted User${userToDemote.length > 1 ? 's' : ''}:*\n` +
                `${usernames.map(name => `• ${name}`).join('\n')}\n\n` +
                `👑 *Demoted By:* @${message.key.participant ? message.key.participant.split('@')[0] : message.key.remoteJid.split('@')[0]}\n\n` +
                `📅 *Date:* ${new Date().toLocaleString()}`;
            await sock.sendMessage(chatId, {
                text: demotionMessage,
                mentions: [...userToDemote, message.key.participant || message.key.remoteJid]
            }, { quoted: message });
        }
        catch (error) {
            console.error('Error in demote command:', error);
            if (error.data === 429) {
                await new Promise(resolve => setTimeout(resolve, 2000));
                try {
                    await sock.sendMessage(chatId, {
                        text: '❌ *Rate limit reached*\n\nPlease try again in a few seconds.'
                    }, { quoted: message });
                }
                catch (retryError) {
                    console.error('Error sending retry message:', retryError);
                }
            }
            else {
                try {
                    await sock.sendMessage(chatId, {
                        text: '❌ *Failed to demote user(s)*\n\nMake sure the bot has sufficient permissions.'
                    }, { quoted: message });
                }
                catch (sendError) {
                    console.error('Error sending error message:', sendError);
                }
            }
        }
    },
    handleDemotionEvent
};
