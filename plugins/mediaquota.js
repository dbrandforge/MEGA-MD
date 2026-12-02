import { canonicalWhatsAppUserId } from '../lib/whatsappIdentity.js';
import { isRootCreator } from '../lib/creatorRegistry.js';
import {
    getMediaQuotaUsage,
    setMediaQuotaLimit,
    resetMediaQuota,
    clearMediaQuotaOverrides,
} from '../lib/mediaQuota.js';

function getMentionedUsers(message) {
    const info = message?.message?.extendedTextMessage?.contextInfo
        || message?.message?.imageMessage?.contextInfo
        || message?.message?.videoMessage?.contextInfo
        || {};
    return [...new Set((info.mentionedJid || []).filter(Boolean))];
}

function formatUsage(usage) {
    const cooldown = usage.cooldownRemainingSeconds
        ? '\nCooldown remaining: ' + usage.cooldownRemainingSeconds + 's'
        : '';
    return [
        '🎛️ *MEDIA QUOTA · ' + usage.jid + '*',
        '',
        'Daily: ' + usage.dailyCount + '/' + usage.dailyLimit + ' (WAT day ' + usage.dailyWindow + ')',
        'Weekly: ' + usage.weeklyCount + '/' + usage.weeklyLimit + ' (Monday week ' + usage.weeklyWindow + ')',
        'Custom daily limit: ' + (usage.hasCustomDailyLimit ? 'Yes' : 'No'),
        'Custom weekly limit: ' + (usage.hasCustomWeeklyLimit ? 'Yes' : 'No'),
        cooldown,
    ].filter(Boolean).join('\n');
}

export default {
    command: 'mediaquota',
    aliases: ['downloadquota', 'dlquota'],
    category: 'downloader',
    description: 'Inspect and manage per-user media download quotas (root creators only).',
    usage: '.mediaquota @user | .mediaquota set @user daily 5 | .mediaquota reset @user all | .mediaquota defaults @user',
    strictOwnerOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const actor = await canonicalWhatsAppUserId(sock, context.senderId || message.key.participant || message.key.remoteJid);
        if (!isRootCreator(actor)) {
            return sock.sendMessage(chatId, {
                text: '⛔ Only the two protected Forge root creators can manage media download quotas.',
            }, { quoted: message });
        }

        const mentions = getMentionedUsers(message);
        if (mentions.length !== 1) {
            return sock.sendMessage(chatId, {
                text: 'Tag exactly one account.\n\n.mediaquota @user\n.mediaquota set @user daily 5\n.mediaquota set @user weekly 10\n.mediaquota reset @user daily|weekly|all\n.mediaquota defaults @user',
            }, { quoted: message });
        }
        const target = await canonicalWhatsAppUserId(sock, mentions[0]) || mentions[0];
        if (!target || isRootCreator(target)) {
            return sock.sendMessage(chatId, {
                text: 'Root creator accounts are permanently exempt from download quotas and cannot be assigned limits.',
            }, { quoted: message });
        }

        const action = String(args?.[0] || 'view').toLowerCase();
        try {
            let usage;
            if (action === 'set') {
                const period = String(args?.[2] || '').toLowerCase();
                const value = args?.[3];
                usage = await setMediaQuotaLimit(target, period, value, actor);
                return sock.sendMessage(chatId, {
                    text: '✅ Updated ' + period + ' download limit for ' + target + '.\n\n' + formatUsage(usage),
                }, { quoted: message });
            }
            if (action === 'reset') {
                const period = String(args?.[2] || 'all').toLowerCase();
                usage = await resetMediaQuota(target, period, actor);
                return sock.sendMessage(chatId, {
                    text: '♻️ Reset ' + period + ' usage for ' + target + '.\n\n' + formatUsage(usage),
                }, { quoted: message });
            }
            if (action === 'defaults') {
                usage = await clearMediaQuotaOverrides(target, actor);
                return sock.sendMessage(chatId, {
                    text: '↩️ Restored default limits (2/day, 5/week) for ' + target + '.\n\n' + formatUsage(usage),
                }, { quoted: message });
            }
            if (!['view', 'usage', 'status'].includes(action)) {
                return sock.sendMessage(chatId, {
                    text: 'Unknown action. Use .mediaquota @user, set, reset or defaults.',
                }, { quoted: message });
            }
            usage = await getMediaQuotaUsage(target);
            return sock.sendMessage(chatId, { text: formatUsage(usage) }, { quoted: message });
        } catch (error) {
            console.error('[mediaquota] admin action failed:', error.message);
            return sock.sendMessage(chatId, {
                text: '❌ Quota administration failed: ' + String(error.message || 'database error').slice(0, 160),
            }, { quoted: message });
        }
    },
};
