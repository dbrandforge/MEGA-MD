import { getChatbotMediaModes, setChatbotMediaMode } from '../lib/chatbotMediaSettings.js';

export default {
    command: 'aivoicemode',
    aliases: ['aivoice', 'voiceoutmode'],
    category: 'admin',
    description: 'Enable or disable explicitly requested AI voice-note replies in this chat.',
    usage: '.aivoicemode on|off|status',
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const action = String(args?.[0] || 'status').toLowerCase();
        if (!['on', 'off', 'status'].includes(action)) {
            return sock.sendMessage(chatId, { text: 'Usage: .aivoicemode on|off|status' }, { quoted: message });
        }
        if (action !== 'status') {
            const saved = await setChatbotMediaMode(chatId, 'aiVoiceReplies', action === 'on');
            if (!saved) return sock.sendMessage(chatId, { text: '❌ AI voice-reply mode could not be saved. No change was confirmed.' }, { quoted: message });
        }
        const modes = await getChatbotMediaModes(chatId);
        return sock.sendMessage(chatId, {
            text: `🎙️ *AI VOICE-REPLY MODE*\n\nStatus: ${modes.aiVoiceReplies ? '🟢 ON' : '🔴 OFF'}\n\n${action === 'status' ? 'No setting changed.' : `AI voice replies switched ${action.toUpperCase()} for this chat.`}\n\nVoice is generated only when a user explicitly asks for a voice reply or singing. Normal chatbot answers remain text.\n\nShared daily voice-note limits: 20 per person across all chats, 30 per chat and 45 across the bot. Incoming voice notes and outgoing AI voice replies use the same allowance. The chatbot must also be enabled.`
        }, { quoted: message });
    }
};
