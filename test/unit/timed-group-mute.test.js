import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockStore = vi.hoisted(() => {
  const values = new Map();
  return {
    values,
    getSettingResult: vi.fn(async (chatId, key) => {
      const id = chatId + ':' + key;
      return { ok:true, found:values.has(id), value:values.get(id) ?? null };
    }),
    saveSettingVerified: vi.fn(async (chatId, key, value) => {
      values.set(chatId + ':' + key, value);
      return true;
    })
  };
});
vi.mock('../../lib/lightweight_store.js', () => ({ default: mockStore }));
vi.mock('../../lib/featureGroups.js', () => ({ FEATURE_GROUPS:[], loadFeatureGroups:vi.fn(async()=>{} ) }));
vi.mock('../../lib/groupFeatureAccess.js', () => ({ hasMaturedMindedFeatures:vi.fn(async()=>true) }));
vi.mock('../../lib/birthdayService.js', () => ({ checkBirthdayGreetings:vi.fn(async()=>({})) }));

import { cancelTimedGroupMuteTimer, scheduleTimedGroupMuteExpiry } from '../../plugins/schedule.js';

const GROUP='120363000000000001@g.us';

describe('timed group mute one-shot expiry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
    mockStore.values.clear();
    vi.clearAllMocks();
  });
  afterEach(() => {
    cancelTimedGroupMuteTimer(GROUP);
    vi.useRealTimers();
  });

  it('fires once at the persisted deadline and clears the mute after WhatsApp unlock succeeds', async () => {
    const until=Date.now()+5000;
    mockStore.values.set(GROUP+':timedGroupMute',{until,startedAt:Date.now()});
    mockStore.values.set(GROUP+':groupLockState',{locked:false});
    mockStore.values.set(GROUP+':groupQuickLock_v1',null);
    const sock={groupSettingUpdate:vi.fn(async()=>{}),sendMessage:vi.fn(async()=>{})};
    scheduleTimedGroupMuteExpiry(sock,GROUP,{until});
    scheduleTimedGroupMuteExpiry(sock,GROUP,{until});
    await vi.advanceTimersByTimeAsync(4999);
    expect(sock.groupSettingUpdate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(sock.groupSettingUpdate).toHaveBeenCalledTimes(1);
    expect(sock.groupSettingUpdate).toHaveBeenCalledWith(GROUP,'not_announcement');
    expect(mockStore.values.get(GROUP+':timedGroupMute')).toMatchObject({until:null,expiredUntil:until});
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
    expect(sock.sendMessage.mock.calls[0][1]).toMatchObject({ mentionAll: true });
    expect(sock.sendMessage.mock.calls[0][1].text).toMatch(/^@all /);
  });

  it('retries an expiry notice after a transient send failure', async () => {
    const until=Date.now()+1000;
    mockStore.values.set(GROUP+':timedGroupMute',{active:true,until});
    mockStore.values.set(GROUP+':groupLockState',{locked:false});
    mockStore.values.set(GROUP+':groupQuickLock_v1',null);
    const sock={
      groupSettingUpdate:vi.fn(async()=>{}),
      sendMessage:vi.fn()
        .mockRejectedValueOnce(new Error('temporary send failure'))
        .mockResolvedValue({})
    };
    scheduleTimedGroupMuteExpiry(sock,GROUP,{active:true,until});
    await vi.advanceTimersByTimeAsync(1000);
    expect(sock.groupSettingUpdate).toHaveBeenCalledTimes(1);
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30000);
    expect(sock.sendMessage).toHaveBeenCalledTimes(2);
    expect(mockStore.values.get(GROUP+':timedGroupMuteExpiryNotice').status).toBe('delivered');
  });

  it('preserves an active recurring lock instead of reopening the group', async () => {
    const until=Date.now()+1000;
    mockStore.values.set(GROUP+':timedGroupMute',{until});
    mockStore.values.set(GROUP+':groupLockState',{locked:true});
    mockStore.values.set(GROUP+':groupQuickLock_v1',null);
    const sock={groupSettingUpdate:vi.fn(async()=>{}),sendMessage:vi.fn(async()=>{})};
    scheduleTimedGroupMuteExpiry(sock,GROUP,{until});
    await vi.advanceTimersByTimeAsync(1000);
    expect(sock.groupSettingUpdate).not.toHaveBeenCalled();
    expect(mockStore.values.get(GROUP+':timedGroupMute')).toMatchObject({until:null});
    expect(sock.sendMessage).toHaveBeenCalledTimes(1);
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('active group lock remains');
    expect(sock.sendMessage.mock.calls[0][1]).toMatchObject({ mentionAll: true });
  });
});
