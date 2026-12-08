import { softUnmuteUser } from './softmute.js';
import store from '../lib/lightweight_store.js';
import { hasMaturedMindedFeatures } from '../lib/groupFeatureAccess.js';
import { setManualGroupUnlockOverride } from './grouplock.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';
import { cancelTimedGroupMuteTimer } from './schedule.js';
import { cancelQuickLock, restoreQuickLock } from './grouplock.js';
import { scheduleTimedGroupMuteExpiry } from './schedule.js';
import { sendGroupAll } from '../lib/groupMentions.js';
import { withGroupControlLock } from '../lib/groupControlQueue.js';

function mention(jid) {
    return `@${(jid || '').split('@')[0]}`;
}

export default {
    command: 'unmute',
    aliases: ['unsoftmute'],
    category: 'admin',
    description: 'Unlock the group or unmute a soft-muted user',
    usage: '.unmute | .unmute @user',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const { chatId, channelInfo } = context;

        let user = null;
        const mentioned = message.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        if (mentioned.length > 0) user = mentioned[0];
        else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
            user = message.message.extendedTextMessage.contextInfo.participant;
        }

        if (context.isRestrictedCreator && !user) {
            return sock.sendMessage(chatId, {
                text: '⛔ Restricted creators can unmute individual ordinary members only; group-wide unlock is not permitted.',
                ...channelInfo
            }, { quoted: message });
        }

        if (context.isRestrictedCreator && user) {
            try {
                const metadata = await getCachedGroupMetadata(sock, chatId);
                const clean = value => String(value || '').split(':')[0].split('@')[0];
                const participant = (metadata.participants || []).find(item =>
                    [item.id, item.lid, item.phoneNumber].some(value =>
                        value && (value === user || clean(value) === clean(user))
                    )
                );
                if (!participant || participant.admin === 'admin' || participant.admin === 'superadmin') {
                    return sock.sendMessage(chatId, {
                        text: '⛔ Restricted creators can only unmute confirmed ordinary members.',
                        ...channelInfo
                    }, { quoted: message });
                }
            } catch {
                return sock.sendMessage(chatId, {
                    text: '❌ I could not verify the target member role. No unmute was applied.',
                    ...channelInfo
                }, { quoted: message });
            }
        }

        if (!user) return withGroupControlLock(chatId, async () => {
            const previousMuteState = await store.getSettingOrThrow(chatId, 'timedGroupMute');
            const previousQuickLock = await cancelQuickLock(chatId, 'manual-unmute');
            cancelTimedGroupMuteTimer(chatId);
            if (!await store.saveSettingVerified(chatId, 'timedGroupMute', { until: null, clearedAt: Date.now() })) {
                if (Number(previousMuteState?.until) > Date.now()) scheduleTimedGroupMuteExpiry(sock, chatId, previousMuteState);
                if (previousQuickLock) await restoreQuickLock(sock, chatId, previousQuickLock).catch(restoreError => console.error('[UNMUTE] Quick-lock recovery failed:', restoreError.message));
                return sock.sendMessage(chatId, {
                    text: '❌ Could not persist the group-unlock state. The group was not changed.',
                    ...channelInfo
                }, { quoted: message });
            }
            try {
                await sock.groupSettingUpdate(chatId, 'not_announcement');
            } catch (error) {
                await store.saveSettingVerified(chatId, 'timedGroupMute', previousMuteState || { until: null, clearedAt: Date.now() });
                if (Number(previousMuteState?.until) > Date.now()) scheduleTimedGroupMuteExpiry(sock, chatId, previousMuteState);
                if (previousQuickLock) await restoreQuickLock(sock, chatId, previousQuickLock).catch(restoreError => console.error('[UNMUTE] Quick-lock recovery failed:', restoreError.message));
                console.error('[UNMUTE] Could not unlock group:', error.message);
                return sock.sendMessage(chatId, {
                    text: '❌ Could not unlock the group. The previous mute record was restored. Make sure the bot is a group admin.',
                    ...channelInfo
                }, { quoted: message });
            }
            // Only the Matured Minded package owns the daily lock/unlock schedule.
            if (await hasMaturedMindedFeatures(chatId)) {
                try { await setManualGroupUnlockOverride(chatId); }
                catch (error) { console.error('[UNMUTE] Manual schedule override could not be saved:', error.message); }
            }
            return sendGroupAll(sock, chatId, '🔊 The group has been unlocked. Members can send messages again.', channelInfo, { quoted: message });
        });

        await softUnmuteUser(chatId, user, sock);

        await sock.sendMessage(chatId, {
            text: `🔊 ${mention(user)} has been unmuted.`,
            mentions: [user],
            ...channelInfo
        }, { quoted: message });
    }
};
