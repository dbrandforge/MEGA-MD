import store from '../lib/lightweight_store.js';
import { isRootCreator } from '../lib/creatorRegistry.js';
import { setVoiceGender, setGeminiVoiceName, getGeminiVoiceName, GEMINI_VOICES } from '../lib/voiceReplies.js';

const SETTING_KEY = 'forgeGuardVoiceGender';

export default {
    command: 'voicegender',
    aliases: ['botvoice'],
    category: 'admin',
    description: 'View the Forge Guard voice or change its male/female voice (root creators only).',
    usage: '.voicegender status|list|male|female [voice name]',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const action = String(args?.[0] || 'status').toLowerCase();
        if (!['status', 'list', 'male', 'female'].includes(action)) {
            return sock.sendMessage(chatId, { text: 'Usage: .voicegender status|list|male|female [voice name]' }, { quoted: message });
        }
        if (action === 'list') {
            return sock.sendMessage(chatId, {
                text: '🎙️ *Voices*\nFemale: ' + GEMINI_VOICES.female.join(', ') + '\nMale: ' + GEMINI_VOICES.male.join(', ')
                    + '\n\nExample: .voicegender female Aoede'
            }, { quoted: message });
        }
        if (action === 'status') {
            const saved = await store.getSetting('global', SETTING_KEY);
            const gender = saved === 'male' ? 'male' : 'female';
            const name = await getGeminiVoiceName(gender);
            const groqBackupEnabled = process.env.GROQ_TTS_ENABLED === 'true' && Boolean(process.env.GROQ_API_KEY);
            return sock.sendMessage(chatId, {
                text: `🎙️ Forge Guard voice: *${gender}* — ${name} (Gemini). ${groqBackupEnabled ? 'Groq Orpheus backup is enabled.' : 'Groq Orpheus backup is disabled unless its usage is explicitly enabled.'} Only root creators can change this setting.`
            }, { quoted: message });
        }
        if (!isRootCreator(context.senderId || message.key.participant || '')) {
            return sock.sendMessage(chatId, {
                text: '⛔ Only a protected root creator can change Forge Guard’s voice model.'
            }, { quoted: message });
        }
        const requestedName = String(args?.[1] || '').trim();
        if (requestedName) {
            if (!await setGeminiVoiceName(action, requestedName)) {
                return sock.sendMessage(chatId, { text: `❌ "${requestedName}" is not a ${action} voice. Use .voicegender list to see the options.` }, { quoted: message });
            }
            return sock.sendMessage(chatId, { text: `✅ Voice set to *${action} — ${requestedName}*.` }, { quoted: message });
        }
        if (!await setVoiceGender(action)) {
            return sock.sendMessage(chatId, { text: '❌ The voice setting could not be saved. No change was confirmed.' }, { quoted: message });
        }
        return sock.sendMessage(chatId, {
            text: `✅ Forge Guard’s voice has been changed to *${action}*. This affects future voice replies.`
        }, { quoted: message });
    }
};
