import { getDailyQuotaConfiguration, setGlobalDailyQuotaLimit } from '../lib/dailyCommandQuota.js';

export default {
    command: 'quotaglobal',
    aliases: ['globalquota'],
    category: 'owner',
    description: 'Set or clear the global daily allowance for echo or image generation.',
    usage: '.quotaglobal <echo|image> <number|off>',
    strictOwnerOnly: true,
    async handler(sock, message, args) {
        const chatId = message.key.remoteJid;
        const quota = String(args?.[0] || '').toLowerCase();
        const value = String(args?.[1] || '').toLowerCase();
        if (!['echo', 'image'].includes(quota) || !value) {
            const config = await getDailyQuotaConfiguration();
            const echo = config.globalLimits.echo ? config.globalLimits.echo + '/day' : 'role defaults';
            const image = config.globalLimits.image ? config.globalLimits.image + '/day' : 'role defaults';
            return sock.sendMessage(chatId, { text: '📊 *Global daily quotas*\n• Echo: ' + echo + '\n• Image generation: ' + image + '\n\nSet: .quotaglobal echo 10\nSet images: .quotaglobal image 5\nClear: .quotaglobal echo off\n\nThe override raises allowances for members and restricted roles. Root creators, creators and normal WhatsApp admins retain their independent access.' }, { quoted: message });
        }
        if (value !== 'off' && (!/^\\d+$/.test(value) || Number(value) < 1 || Number(value) > 1000)) {
            return sock.sendMessage(chatId, { text: 'Use a whole number from 1 to 1000, or off to clear the override.' }, { quoted: message });
        }
        const limit = await setGlobalDailyQuotaLimit(quota, value === 'off' ? null : Number(value));
        return sock.sendMessage(chatId, { text: limit === null ? '✅ The global ' + quota + ' quota override has been cleared. Role defaults are active again.' : '✅ Global ' + quota + ' allowance set to ' + limit + ' uses per person per Lagos day for members and restricted roles.' }, { quoted: message });
    }
};
