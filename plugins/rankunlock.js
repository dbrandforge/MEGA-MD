import store from '../lib/lightweight_store.js';
import { isRootCreator } from '../lib/creatorRegistry.js';

export default {
    command: 'rankunlock',
    aliases: ['rankingunlock'],
    category: 'owner',
    description: 'Unlock ranking commands in this group.',
    rootOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        if (!context.senderIsRootCreator && !message.key.fromMe && !isRootCreator(context.senderId)) throw new Error('Only a protected root creator can unlock rankings.');
        if (!await store.saveSettingVerified('global', 'rankingLocked', false)) throw new Error('Ranking unlock could not be persisted.');
        return sock.sendMessage(chatId, { text: '🔓 Ranking system unlocked. All ranking commands are available again.' }, { quoted: message });
    }
};
