import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
    saveSetting: vi.fn(async () => {}),
    getSetting: vi.fn(async () => null),
    getSettingOrThrow: vi.fn(async () => null),
    saveSettingVerified: vi.fn(async () => true),
    setManualUnlock: vi.fn(async () => true),
    recordGroupLockFailure: vi.fn(() => true),
    cancelQuickLock: vi.fn(async () => null),
    restoreQuickLock: vi.fn(async () => true),
    scheduleTimedMute: vi.fn(() => true),
    cancelTimedMute: vi.fn(() => true),
    softUnmuteUser: vi.fn(async () => true)
}));

vi.mock('../../lib/lightweight_store.js', () => ({
    default: { saveSetting: mocks.saveSetting, getSetting: mocks.getSetting, getSettingOrThrow: mocks.getSettingOrThrow, saveSettingVerified: mocks.saveSettingVerified }
}));
vi.mock('../../lib/groupFeatureAccess.js', () => ({
    hasMaturedMindedFeatures: vi.fn(async () => true)
}));
vi.mock('../../plugins/grouplock.js', () => ({
    setManualGroupUnlockOverride: mocks.setManualUnlock,
    recordGroupLockFailure: mocks.recordGroupLockFailure,
    cancelQuickLock: mocks.cancelQuickLock,
    restoreQuickLock: mocks.restoreQuickLock
}));
vi.mock('../../plugins/schedule.js', () => ({
    scheduleTimedGroupMuteExpiry: mocks.scheduleTimedMute,
    cancelTimedGroupMuteTimer: mocks.cancelTimedMute
}));
vi.mock('../../plugins/softmute.js', () => ({
    softUnmuteUser: mocks.softUnmuteUser
}));

import store from '../../lib/lightweight_store.js';
import { setManualGroupUnlockOverride } from '../../plugins/grouplock.js';
import unmute from '../../plugins/unmute.js';

const GROUP = '120363000000000001@g.us';

describe('.unmute group inverse behaviour', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('passes the live socket when unmuting an individual member', async () => {
        const user = '2348000000000@s.whatsapp.net';
        const sock = { groupSettingUpdate: vi.fn(async () => {}), sendMessage: vi.fn(async () => {}) };
        const message = {
            key: { remoteJid: GROUP },
            message: { extendedTextMessage: { contextInfo: { mentionedJid: [user] } } }
        };

        await unmute.handler(sock, message, [], { chatId: GROUP, channelInfo: {} });

        expect(mocks.softUnmuteUser).toHaveBeenCalledWith(GROUP, user, sock);
        expect(sock.groupSettingUpdate).not.toHaveBeenCalled();
    });

    it('restores the previous timed and quick-lock deadlines if WhatsApp rejects manual unmute', async () => {
        const previousMute = { until: Date.now() + 60000, startedAt: Date.now() - 1000 };
        const previousQuick = { status: 'scheduled', startAt: Date.now() + 30000, durationMs: 60000 };
        mocks.getSettingOrThrow.mockResolvedValue(previousMute);
        mocks.cancelQuickLock.mockResolvedValue(previousQuick);
        const sock = {
            groupSettingUpdate: vi.fn(async () => { throw new Error('temporary WhatsApp failure'); }),
            sendMessage: vi.fn(async () => {})
        };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await unmute.handler(sock, message, [], { chatId: GROUP, channelInfo: {} });

        expect(mocks.scheduleTimedMute).toHaveBeenCalledWith(sock, GROUP, previousMute);
        expect(mocks.restoreQuickLock).toHaveBeenCalledWith(sock, GROUP, previousQuick);
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP, expect.objectContaining({
            text: expect.stringContaining('previous mute and schedule state were restored')
        }), { quoted: message });
    });


    it('accepts a typed phone number when unmuting an individual member', async () => {
        const sock = { groupSettingUpdate: vi.fn(async () => {}), sendMessage: vi.fn(async () => {}) };
        const message = { key: { remoteJid: GROUP }, message: { conversation: '.unmute 08012345678' } };

        await unmute.handler(sock, message, ['08012345678'], { chatId: GROUP, channelInfo: {} });

        expect(mocks.softUnmuteUser).toHaveBeenCalledWith(GROUP, '2348012345678@s.whatsapp.net', sock);
        expect(sock.groupSettingUpdate).not.toHaveBeenCalled();
    });

    it('does not announce an unlock when WhatsApp still reports admin-only posting', async () => {
        const sock = {
            groupSettingUpdate: vi.fn(async () => {}),
            groupMetadata: vi.fn(async () => ({ announce: true })),
            sendMessage: vi.fn(async () => {})
        };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await unmute.handler(sock, message, [], { chatId: GROUP, channelInfo: {} });

        expect(sock.groupMetadata).toHaveBeenCalledTimes(2);
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP, expect.objectContaining({
            text: expect.stringContaining('WhatsApp still reports the group as admin-only')
        }), { quoted: message });
        expect(sock.sendMessage).not.toHaveBeenCalledWith(GROUP, expect.objectContaining({
            text: expect.stringContaining('WhatsApp confirms')
        }), expect.anything());
    });

    it('unlocks the group and clears timed-mute state when no member is tagged', async () => {
        const sock = { groupSettingUpdate: vi.fn(async () => {}), groupMetadata: vi.fn(async () => ({ announce: false })), sendMessage: vi.fn(async () => {}) };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await unmute.handler(sock, message, [], {
            chatId: GROUP,
            channelInfo: {}
        });

        expect(mocks.setManualUnlock.mock.invocationCallOrder[0]).toBeLessThan(sock.groupSettingUpdate.mock.invocationCallOrder[0]);
        expect(sock.groupSettingUpdate).toHaveBeenCalledWith(GROUP, 'not_announcement');
        expect(sock.groupMetadata).toHaveBeenCalledWith(GROUP);
        expect(store.saveSettingVerified).toHaveBeenCalledWith(
            GROUP,
            'timedGroupMute',
            expect.objectContaining({ until: null })
        );
        expect(setManualGroupUnlockOverride).toHaveBeenCalledWith(GROUP);
        expect(sock.sendMessage).toHaveBeenCalledWith(
            GROUP,
            expect.objectContaining({ text: expect.stringContaining('@all'), mentionAll: true }),
            { quoted: message }
        );
    });
});
