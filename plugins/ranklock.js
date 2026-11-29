import store from '../lib/lightweight_store.js';

export default {
    command: 'ranklock',
    aliases: ['rankinglock'],
    category: 'owner',
    description: 'Lock ranking commands globally.',
    rootOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        if (!await store.saveSettingVerified('global', 'rankingLocked', true)) throw new Error('Ranking lock could not be persisted.');
        return sock.sendMessage(chatId, { text: '🔒 Ranking system locked. No one can run ranking displays until the creator unlocks it.' }, { quoted: message });
    }
};
