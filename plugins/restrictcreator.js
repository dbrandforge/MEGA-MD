import { addRestrictedCreator } from '../lib/restrictedCreators.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';

export default {
    command: 'restrictcreator',
    aliases: ['limitcreator'],
    category: 'owner',
    description: 'Assign restricted creator access to a user.',
    usage: '.restrictcreator @user',
    rootOnly: false,
    async handler(sock, message, args, context) {
        const targets = await getRoleCommandTargets(sock, context.chatId || message.key.remoteJid, message);
        if (!targets.length) return sock.sendMessage(context.chatId || message.key.remoteJid, { text: 'Mention or reply to the person you want to assign as a restricted creator.' }, { quoted: message });
        const result = await addRestrictedCreator(context.senderId, targets);
        return sock.sendMessage(context.chatId || message.key.remoteJid, {
            text: result.added ? '🔐 Restricted creator access assigned. This role can manage games and mute/unmute ordinary members, but cannot use root-only controls or general admin commands.' : 'That account already has restricted creator access, or the target is a protected root creator.'
        }, { quoted: message });
    }
};
