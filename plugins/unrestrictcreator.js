import { removeRestrictedCreator } from '../lib/restrictedCreators.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';

export default {
    command: 'unrestrictcreator',
    aliases: ['unlimitcreator'],
    category: 'owner',
    description: 'Remove restricted creator access from a user.',
    usage: '.unrestrictcreator @user',
    rootOnly: false,
    async handler(sock, message, args, context) {
        const targets = await getRoleCommandTargets(sock, context.chatId || message.key.remoteJid, message);
        if (!targets.length) return sock.sendMessage(context.chatId || message.key.remoteJid, { text: 'Mention or reply to the restricted creator you want to remove.' }, { quoted: message });
        const result = await removeRestrictedCreator(context.senderId, targets);
        return sock.sendMessage(context.chatId || message.key.remoteJid, {
            text: result.removed ? '✅ Restricted creator access removed.' : 'No restricted creator role was found for that account.'
        }, { quoted: message });
    }
};
