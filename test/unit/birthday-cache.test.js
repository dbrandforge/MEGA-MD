import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockStore = vi.hoisted(() => {
    const values = new Map();
    return {
        values,
        getSetting: vi.fn(async (scope, key) => values.get(scope + ':' + key) ?? null),
        saveSettingVerified: vi.fn(async (scope, key, value) => {
            values.set(scope + ':' + key, value);
            return true;
        })
    };
    it('keeps completed celebrants out of the pending cache when a new birthday is registered later that day', async () => {
        const sock = {
            groupFetchAllParticipating: vi.fn(async () => ({
                [GROUP_A]: { participants: [
                    { id: USER },
                    { id: '2348222222222@s.whatsapp.net' }
                ] }
            })),
            sendMessage: vi.fn(async () => ({ key: { id: 'sent-message' } }))
        };
        const now = new Date('2026-11-12T07:00:00.000Z');
        await checkBirthdayGreetings(sock, now);

        const registry = mockStore.values.get('global:' + BIRTHDAY_KEY);
        registry.users['2348222222222'] = {
            userId: '2348222222222',
            jid: '2348222222222@s.whatsapp.net',
            name: 'Bola',
            birthday: { day: 12, month: 11 },
            groups: {},
            deliveries: {}
        };
        mockStore.values.set('global:' + BIRTHDAY_KEY, registry);

        const cache = await refreshBirthdayCache(sock, now);
        expect(cache.pendingUserIds).toEqual(['2348222222222']);
        expect(cache.completedUserIds).toEqual(['2348000000000']);
        expect(cache.users['2348000000000']).toBeUndefined();
        expect(cache.users['2348222222222']).toBeDefined();
    });

});

vi.mock('../../lib/lightweight_store.js', () => ({ default: mockStore }));

import { checkBirthdayGreetings, refreshBirthdayCache, BIRTHDAY_KEY, BIRTHDAY_DAILY_CACHE_KEY } from '../../lib/birthdayService.js';

const USER = '2348000000000@s.whatsapp.net';
const GROUP_A = '120363000000000001@g.us';
const GROUP_B = '120363000000000002@g.us';

describe('durable daily birthday cache', () => {
    beforeEach(() => {
        mockStore.values.clear();
        vi.clearAllMocks();
        mockStore.values.set('global:' + BIRTHDAY_KEY, {
            users: {
                '2348000000000': {
                    userId: '2348000000000',
                    jid: USER,
                    name: 'Ada',
                    birthday: { day: 12, month: 11 },
                    groups: {},
                    deliveries: {}
                }
            }
        });
    });

    it('loads all matching groups once, sends a DM and tagged group greeting, then clears the pending cache entry', async () => {
        const sock = {
            groupFetchAllParticipating: vi.fn(async () => ({
                [GROUP_A]: { participants: [{ id: USER }] },
                [GROUP_B]: { participants: [{ id: '2348111111111@s.whatsapp.net' }] }
            })),
            sendMessage: vi.fn(async () => ({ key: { id: 'sent-message' } }))
        };

        const result = await checkBirthdayGreetings(sock, new Date('2026-11-12T07:00:00.000Z'));

        expect(sock.groupFetchAllParticipating).toHaveBeenCalledTimes(1);
        expect(result).toMatchObject({ groupsSent: 1, dmsSent: 1, pending: 0 });
        expect(sock.sendMessage).toHaveBeenCalledTimes(2);
        expect(sock.sendMessage).toHaveBeenCalledWith(USER, expect.objectContaining({
            text: expect.stringContaining('HAPPY BIRTHDAY')
        }));
        expect(sock.sendMessage).toHaveBeenCalledWith(GROUP_A, expect.objectContaining({
            mentions: [USER],
            text: expect.stringContaining('@2348000000000')
        }));
        const cache = mockStore.values.get('global:' + BIRTHDAY_DAILY_CACHE_KEY);
        expect(cache.pendingUserIds).toEqual([]);
        expect(cache.completedUserIds).toEqual(['2348000000000']);
    });

    it('does not resend completed greetings during the same Lagos day', async () => {
        mockStore.values.set('global:' + BIRTHDAY_KEY, {
            users: {
                '2348000000000': {
                    userId: '2348000000000', jid: USER, name: 'Ada',
                    birthday: { day: 13, month: 11 }, groups: {}, deliveries: {}
                }
            }
        });
        const sock = {
            groupFetchAllParticipating: vi.fn(async () => ({
                [GROUP_A]: { participants: [{ id: USER }] }
            })),
            sendMessage: vi.fn(async () => ({ key: { id: 'sent-message' } }))
        };
        await checkBirthdayGreetings(sock, new Date('2026-11-13T07:00:00.000Z'));
        await checkBirthdayGreetings(sock, new Date('2026-11-13T08:00:00.000Z'));
        expect(sock.sendMessage).toHaveBeenCalledTimes(2);
        expect(sock.groupFetchAllParticipating).toHaveBeenCalledTimes(1);
    });
});
