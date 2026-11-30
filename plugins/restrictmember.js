import { addRestrictedMember } from '../lib/restrictedMembers.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';
import { isRootCreator, isCreatorAccount } from '../lib/creatorRegistry.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';

export default {
    command: 'restrictmember',
    aliases: ['memberrestrict'],
    category: 'admin',
    description: 'Limit a member to chatbot interactions only.',
    usage: '.restrictmember @user',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const targets = await getRoleCommandTargets(sock, chatId, message);
        if (!targets.length) return sock.sendMessage(chatId, { text: 'Mention or reply to the member you want to restrict.' }, { quoted: message });
        if (targets.some(id => isRootCreator(id) || isCreatorAccount(id))) return sock.sendMessage(chatId, { text: 'Protected Creator accounts cannot be restricted.' }, { quoted: message });
        if (context.isRestrictedCreator || context.isRestrictedAdmin) {
            const metadata = await getCachedGroupMetadata(sock, chatId);
            const adminTargets = targets.filter(target => (metadata.participants || []).some(participant =>
                [participant.id, participant.lid, participant.phoneNumber].includes(target) && participant.admin
            ));
            if (adminTargets.length) return sock.sendMessage(chatId, { text: 'Restricted roles can restrict ordinary members only, not Admins.' }, { quoted: message });
        }
        const result = await addRestrictedMember(chatId, targets);
        return sock.sendMessage(chatId, { text: result.added ? '🔒 Member restricted. They can interact with the chatbot only; bot commands and games are disabled.' : 'That member is already restricted.' }, { quoted: message });
    }
};
