import { softUnmuteUser } from './softmute.js';
import store from '../lib/lightweight_store.js';
import { hasMaturedMindedFeatures } from '../lib/groupFeatureAccess.js';
import { setManualGroupUnlockOverride, recordGroupLockFailure } from './grouplock.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';
import { cancelTimedGroupMuteTimer } from './schedule.js';
import { cancelQuickLock, restoreQuickLock } from './grouplock.js';
import { scheduleTimedGroupMuteExpiry } from './schedule.js';
import { sendGroupAll } from '../lib/groupMentions.js';
import { withGroupControlLock } from '../lib/groupControlQueue.js';
import { extractGroupTargetJids } from '../lib/groupTarget.js';

function mention(jid) {
    return `@${(jid || '').split('@')[0]}`;
}

export default {
    command: 'unmute',
    aliases: ['unsoftmute'],
    category: 'admin',
    description: 'Unlock the group or unmute a soft-muted user',
    usage: '.unmute | .unmute @user | .unmute 2348012345678',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const { chatId, channelInfo } = context;

        const user = extractGroupTargetJids(message, args);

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
            const hasSchedule = await hasMaturedMindedFeatures(chatId);
            const lockKeys = ['groupLockManualOverride', 'groupLockState', 'groupLockLastAction'];
            const previousLockValues = hasSchedule
                ? await Promise.all(lockKeys.map(key => store.getSettingOrThrow(chatId, key)))
                : [];
            const previousQuickLock = await cancelQuickLock(chatId, 'manual-unmute');
            cancelTimedGroupMuteTimer(chatId);

            const restorePreviousTimers = async () => {
                if (Number(previousMuteState?.until) > Date.now()) {
                    scheduleTimedGroupMuteExpiry(sock, chatId, previousMuteState);
                }
                if (previousQuickLock) {
                    await restoreQuickLock(sock, chatId, previousQuickLock)
                        .catch(error => console.error('[UNMUTE] Quick-lock recovery failed:', error.message));
                }
            };
            const restorePreviousLockState = async () => {
                if (!hasSchedule) return;
                for (let index = 0; index < lockKeys.length; index += 1) {
                    const restored = await store.saveSettingVerified(chatId, lockKeys[index], previousLockValues[index] ?? null);
                    if (!restored) throw new Error('Previous group-lock schedule state could not be restored.');
                }
            };

            if (!await store.saveSettingVerified(chatId, 'timedGroupMute', { until: null, clearedAt: Date.now() })) {
                await restorePreviousTimers();
                return sock.sendMessage(chatId, {
                    text: '❌ Could not persist the group-unlock state. The group was not changed.',
                    ...channelInfo
                }, { quoted: message });
            }

            // Persist the manual override BEFORE changing WhatsApp. The 15-second
            // scheduler must never race the command and immediately re-lock the group.
            if (hasSchedule) {
                try {
                    await setManualGroupUnlockOverride(chatId);
                } catch (error) {
                    await store.saveSettingVerified(chatId, 'timedGroupMute', previousMuteState || { until: null, clearedAt: Date.now() });
                    await restorePreviousLockState().catch(restoreError => console.error('[UNMUTE] Lock-state rollback failed:', restoreError.message));
                    await restorePreviousTimers();
                    console.error('[UNMUTE] Manual schedule override could not be saved:', error.message);
                    return sock.sendMessage(chatId, {
                        text: '❌ The daily lock override could not be saved. I did not change the WhatsApp group setting.',
                        ...channelInfo
                    }, { quoted: message });
                }
            }

            try {
                await sock.groupSettingUpdate(chatId, 'not_announcement');
            } catch (error) {
                recordGroupLockFailure(chatId, 'manual unmute', error);
                await store.saveSettingVerified(chatId, 'timedGroupMute', previousMuteState || { until: null, clearedAt: Date.now() });
                await restorePreviousLockState().catch(restoreError => console.error('[UNMUTE] Lock-state rollback failed:', restoreError.message));
                await restorePreviousTimers();
                console.error('[UNMUTE] Could not unlock group:', error.message);
                return sock.sendMessage(chatId, {
                    text: '❌ WhatsApp rejected the unlock request. The previous mute and schedule state were restored. Make sure the bot is a group admin.',
                    ...channelInfo
                }, { quoted: message });
            }

            // WhatsApp can acknowledge the request before the group metadata view
            // catches up. Never announce success until it reports announce=false.
            let announceState = null;
            for (let attempt = 0; attempt < 2; attempt += 1) {
                try {
                    const metadata = await sock.groupMetadata(chatId);
                    announceState = typeof metadata?.announce === 'boolean' ? metadata.announce : null;
                } catch (error) {
                    console.warn('[UNMUTE] Group-setting verification read failed:', error.message);
                }
                if (announceState === false) break;
                if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 500));
            }
            if (announceState !== false) {
                // Keep the durable manual override: the scheduler must not fight
                // an unlock request whose final WhatsApp state is still uncertain.
                return sock.sendMessage(chatId, {
                    text: '⚠️ I sent the unlock request, but WhatsApp still reports the group as admin-only or did not return a verifiable setting. I have paused the scheduled re-lock for today. Please check the group setting, then run *.unmute* again if needed.',
                    ...channelInfo
                }, { quoted: message });
            }

            return sendGroupAll(sock, chatId, '🔊 The group has been unlocked. WhatsApp confirms that all members can send messages again.', channelInfo, { quoted: message });
        });

        await softUnmuteUser(chatId, user, sock);

        await sock.sendMessage(chatId, {
            text: `🔊 ${mention(user)} has been unmuted.`,
            mentions: [user],
            ...channelInfo
        }, { quoted: message });
    }
};
