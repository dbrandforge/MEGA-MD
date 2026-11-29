import { addRestrictedMember, expandRestrictedMemberIdentifiers } from '../lib/restrictedMembers.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';
import { isRootCreator } from '../lib/creatorRegistry.js';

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
        if (targets.some(isRootCreator)) return sock.sendMessage(chatId, { text: 'Protected root creators cannot be restricted.' }, { quoted: message });
        const expanded = await expandRestrictedMemberIdentifiers(sock, chatId, targets);
        const result = await addRestrictedMember(chatId, expanded);
        return sock.sendMessage(chatId, { text: result.added ? '🔒 Member restricted. They can interact with the chatbot only; bot commands and games are disabled.' : 'That member is already restricted.' }, { quoted: message });
    }
};
