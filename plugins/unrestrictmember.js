import { removeRestrictedMember, expandRestrictedMemberIdentifiers } from '../lib/restrictedMembers.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';

export default {
    command: 'unrestrictmember',
    aliases: ['memberunrestrict'],
    category: 'admin',
    description: 'Restore normal bot access to a restricted member.',
    usage: '.unrestrictmember @user',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const targets = await getRoleCommandTargets(sock, chatId, message);
        if (!targets.length) return sock.sendMessage(chatId, { text: 'Mention or reply to the restricted member you want to restore.' }, { quoted: message });
        const expanded = await expandRestrictedMemberIdentifiers(sock, chatId, targets);
        const removed = await removeRestrictedMember(chatId, expanded);
        return sock.sendMessage(chatId, { text: removed ? '✅ Normal bot access restored for that member.' : 'No restricted-member role was found for that account.' }, { quoted: message });
    }
};
