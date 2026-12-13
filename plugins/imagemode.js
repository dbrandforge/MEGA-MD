import { getChatbotMediaModes, setChatbotMediaMode } from '../lib/chatbotMediaSettings.js';

export default {
    command: 'imagemode',
    aliases: ['imagechat', 'imageai'],
    category: 'admin',
    description: 'Enable or disable contextual AI understanding of images in this chat.',
    usage: '.imagemode on|off|status',
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const action = String(args?.[0] || 'status').toLowerCase();
        if (!['on', 'off', 'status'].includes(action)) {
            return sock.sendMessage(chatId, { text: 'Usage: .imagemode on|off|status' }, { quoted: message });
        }
        if (action !== 'status') {
            const saved = await setChatbotMediaMode(chatId, 'images', action === 'on');
            if (!saved) return sock.sendMessage(chatId, { text: '❌ Image mode could not be saved. No change was confirmed.' }, { quoted: message });
        }
        const modes = await getChatbotMediaModes(chatId);
        return sock.sendMessage(chatId, {
            text: `🖼️ *IMAGE INTELLIGENCE MODE*\\n\\nStatus: ${modes.images ? '🟢 ON' : '🔴 OFF'}\\n\\n${action === 'status' ? 'No setting changed.' : `Image understanding switched ${action.toUpperCase()} for this chat.`}\\n\\nImages up to 6 MB are downsampled before remote vision analysis. Daily caps: 10 per person, 20 per chat and 30 across the bot. The chatbot must also be enabled. In groups, Forge Guard only processes images when directly addressed by mention or reply.`
        }, { quoted: message });
    }
};
