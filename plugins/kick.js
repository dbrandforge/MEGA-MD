import { isConfiguredOwner } from '../lib/isOwner.js';
import { isRootCreator } from '../lib/creatorRegistry.js';
import { extractGroupTargetJids } from '../lib/groupTarget.js';
import { markBotKickRemoval, clearBotKickRemoval } from '../lib/groupRemovalIntent.js';

export default {
    command: 'kick',
    aliases: ['remove', 'fire'],
    category: 'admin',
    description: 'Remove user(s) from the group',
    usage: '.kick @user [reason], reply with .kick [reason], or .kick 2348012345678 [reason]',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const isBotAdmin = context.isBotAdmin;
        const usersToKick = extractGroupTargetJids(message, args, { multiple: true });
        const reason = String(args.join(' ')).replace(/@[\w.-]+/g, ' ').replace(/\+?\d[\d\s()-]{7,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
        if (usersToKick.length === 0) {
            await sock.sendMessage(chatId, {
                text: '❌ *Please mention, reply to, or enter a member’s phone number*\n\nUsage: `.kick @user`, `.kick 2348012345678`, or reply with `.kick`'
            }, { quoted: message });
            return;
        }
        const botId = sock.user?.id || '';
        const botLid = sock.user?.lid || '';
        const botPhoneNumber = botId.includes(':') ? botId.split(':')[0] : (botId.includes('@') ? botId.split('@')[0] : botId);
        const botIdFormatted = `${botPhoneNumber }@s.whatsapp.net`;
        const botLidNumeric = botLid.includes(':') ? botLid.split(':')[0] : (botLid.includes('@') ? botLid.split('@')[0] : botLid);
        const botLidWithoutSuffix = botLid.includes('@') ? botLid.split('@')[0] : botLid;
        let metadata;
        try { metadata = await sock.groupMetadata(chatId); }
        catch {
            await sock.sendMessage(chatId, { text: '❌ I could not verify the target members’ roles. No one was removed.' }, { quoted: message });
            return;
        }
        const participants = metadata.participants || [];
        const actorIsRootCreator = Boolean(context.senderIsRootCreator || message.key.fromMe || isRootCreator(context.senderId));
        const cleanIdentity = value => String(value || '').split(':')[0].split('@')[0];
        const matchedTargets = usersToKick.map(userId => {
            const target = participants.find(p => [p.id, p.lid, p.phoneNumber].some(value =>
                value && (value === userId || cleanIdentity(value) === cleanIdentity(userId))
            ));
            const identities = [userId, target?.id, target?.lid, target?.phoneNumber].filter(Boolean);
            return { userId, target, isCreator: identities.some(id => isRootCreator(id) || isConfiguredOwner(id)), isAdmin: target?.admin === 'admin' || target?.admin === 'superadmin' };
        });
        if (matchedTargets.some(item => item.isCreator)) {
            await sock.sendMessage(chatId, { text: actorIsRootCreator
                ? '🛡️ My Creator is not a removal target. Even creator privileges have limits when it comes to protecting the Creator. 😂'
                : '🚨 You lack respect! You want to remove my Creator? I’m sorry, I cannot remove the person who created me. Who are you to instigate me against my Creator? 😂🛡️'
            }, { quoted: message });
            return;
        }
        if (matchedTargets.some(item => !item.target)) {
            await sock.sendMessage(chatId, { text: '❌ One or more targets could not be confirmed as current group members. No one was removed.' }, { quoted: message });
            return;
        }
        if (!actorIsRootCreator && matchedTargets.some(item => item.isAdmin)) {
            await sock.sendMessage(chatId, { text: '⛔ Admins cannot remove fellow admins. My Creator alone can override that boundary.' }, { quoted: message });
            return;
        }
        if (!isBotAdmin) {
            await sock.sendMessage(chatId, {
                text: '❌ *Please make the bot an admin first*. I can identify the target and protect my Creator, but WhatsApp will not let me remove members without admin permission.'
            }, { quoted: message });
            return;
        }
        const isTryingToKickBot = usersToKick.some((userId) => {
            const userPhoneNumber = userId.includes(':') ? userId.split(':')[0] : (userId.includes('@') ? userId.split('@')[0] : userId);
            const userLidNumeric = userId.includes('@lid') ? userId.split('@')[0].split(':')[0] : '';
            const directMatch = (userId === botId ||
                userId === botLid ||
                userId === botIdFormatted ||
                userPhoneNumber === botPhoneNumber ||
                (userLidNumeric && botLidNumeric && userLidNumeric === botLidNumeric));
            if (directMatch) {
                return true;
            }
            const participantMatch = participants.some((p) => {
                const pPhoneNumber = p.phoneNumber ? p.phoneNumber.split('@')[0] : '';
                const pId = p.id ? p.id.split('@')[0] : '';
                const pLid = p.lid ? p.lid.split('@')[0] : '';
                const pFullId = p.id || '';
                const pFullLid = p.lid || '';
                const pLidNumeric = pLid.includes(':') ? pLid.split(':')[0] : pLid;
                const isThisParticipantBot = (pFullId === botId ||
                    (botLid && pFullLid === botLid) ||
                    (botLidNumeric && pLidNumeric === botLidNumeric) ||
                    pPhoneNumber === botPhoneNumber ||
                    pId === botPhoneNumber ||
                    p.phoneNumber === botIdFormatted ||
                    (botLid && pLid && botLidWithoutSuffix === pLid));
                if (isThisParticipantBot) {
                    return (userId === pFullId ||
                        userId === pFullLid ||
                        userPhoneNumber === pPhoneNumber ||
                        userPhoneNumber === pId ||
                        userId === p.phoneNumber ||
                        (pLid && userLidNumeric && userLidNumeric === pLidNumeric) ||
                        (userLidNumeric && pLidNumeric && userLidNumeric === pLidNumeric));
                }
                return false;
            });
            return participantMatch;
        });
        if (isTryingToKickBot) {
            await sock.sendMessage(chatId, {
                text: "❌ *I can't kick myself* 🤖"
            }, { quoted: message });
            return;
        }
        const resolvedKickTargets = matchedTargets.map(item => item.target.id || item.target.lid || item.userId);
        const mentionTargets = matchedTargets.map(item => item.target.phoneNumber || item.target.id || item.userId);
        let removalSucceeded = false;
        try {
            markBotKickRemoval(chatId, matchedTargets.flatMap(item => [item.userId, item.target?.id, item.target?.lid, item.target?.phoneNumber]), reason);
            await sock.groupParticipantsUpdate(chatId, resolvedKickTargets, 'remove');
            removalSucceeded = true;
            const usernames = mentionTargets.map(jid => `@${String(jid).split('@')[0].split(':')[0]}`);
            await sock.sendMessage(chatId, {
                text: `🚫 *User${resolvedKickTargets.length > 1 ? 's' : ''} Removed*\n\n${usernames.join(', ')} ${resolvedKickTargets.length > 1 ? 'have' : 'has'} been kicked from the group!${reason ? `\nReason: ${reason}` : ''}`,
                mentions: mentionTargets
            }, { quoted: message });
        }
        catch (error) {
            if (!removalSucceeded) clearBotKickRemoval(chatId, matchedTargets.flatMap(item => [item.userId, item.target?.id, item.target?.lid, item.target?.phoneNumber]));
            console.error('Error in kick command:', error);
            await sock.sendMessage(chatId, {
                text: '❌ *Failed to kick user(s)*\n\nMake sure the bot has sufficient permissions.'
            }, { quoted: message });
        }
    }
};
