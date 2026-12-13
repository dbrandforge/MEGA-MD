import store from '../lib/lightweight_store.js';
import { isRootCreator } from '../lib/creatorRegistry.js';
import { setVoiceGender } from '../lib/voiceReplies.js';

const SETTING_KEY = 'forgeGuardVoiceGender';

export default {
    command: 'voicegender',
    aliases: ['botvoice', 'voicegender'],
    category: 'admin',
    description: 'View the Forge Guard voice or change its male/female voice (root creators only).',
    usage: '.voicegender status|male|female',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const action = String(args?.[0] || 'status').toLowerCase();
        if (!['status', 'male', 'female'].includes(action)) {
            return sock.sendMessage(chatId, { text: 'Usage: .voicegender status|male|female' }, { quoted: message });
        }
        if (action === 'status') {
            const saved = await store.getSetting('global', SETTING_KEY);
            const gender = saved === 'male' ? 'male' : 'female';
            return sock.sendMessage(chatId, {
                text: `🎙️ Forge Guard voice: *${gender}* (Groq Orpheus). Only root creators can change this setting.`
            }, { quoted: message });
        }
        if (!isRootCreator(context.senderId || message.key.participant || '')) {
            return sock.sendMessage(chatId, {
                text: '⛔ Only a protected root creator can change Forge Guard’s voice model.'
            }, { quoted: message });
        }
        if (!await setVoiceGender(action)) {
            return sock.sendMessage(chatId, { text: '❌ The voice setting could not be saved. No change was confirmed.' }, { quoted: message });
        }
        return sock.sendMessage(chatId, {
            text: `✅ Forge Guard’s voice has been changed to *${action}*. This affects future voice replies.`
        }, { quoted: message });
    }
};
