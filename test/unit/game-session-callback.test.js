import { afterEach, describe, expect, it, vi } from 'vitest';
import store from '../../lib/lightweight_store.js';
import {
  claimGameSessionValue,
  rotateGameSessionRuntime
} from '../../lib/gameSessionRuntime.js';
import { isOutboundScopeCurrent } from '../../lib/messageScopedSocket.js';
import { scheduleGameSessionCallback } from '../../lib/gameSessionCallback.js';

describe('game-session delayed callback fencing', () => {
  afterEach(() => vi.useRealTimers());

  it('does not execute a callback after its session has ended', async () => {
    vi.useFakeTimers();
    const sock = { sendMessage: vi.fn() };
    const session = { id: 'session-a', active: true };
    const callback = vi.fn();
    scheduleGameSessionCallback(sock, callback, 100, {
      isCurrent: () => session.active && session.id === 'session-a'
    });

    session.active = false;
    await vi.advanceTimersByTimeAsync(100);

    expect(callback).not.toHaveBeenCalled();
    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it('does not execute a callback after its session has been replaced', async () => {
    vi.useFakeTimers();
    const sock = { sendMessage: vi.fn() };
    let currentSessionId = 'session-a';
    const callback = vi.fn();
    scheduleGameSessionCallback(sock, callback, 100, {
      isCurrent: () => currentSessionId === 'session-a'
    });

    currentSessionId = 'session-b';
    await vi.advanceTimersByTimeAsync(100);

    expect(callback).not.toHaveBeenCalled();
  });

  it('suppresses a delayed send if the session is replaced while the callback awaits', async () => {
    vi.useFakeTimers();
    const sock = { sendMessage: vi.fn().mockResolvedValue({ key: { id: 'sent' } }) };
    let currentSessionId = 'session-a';
    let release;
    scheduleGameSessionCallback(sock, async () => {
      await new Promise(resolve => { release = resolve; });
      await sock.sendMessage('test@g.us', { text: 'obsolete prompt' });
    }, 10, {
      isCurrent: () => currentSessionId === 'session-a'
    });

    await vi.advanceTimersByTimeAsync(10);
    currentSessionId = 'session-b';
    release();
    await vi.advanceTimersByTimeAsync(0);

    expect(sock.sendMessage).not.toHaveBeenCalled();
  });

  it('blocks delayed persistence after the WhatsApp runtime reconnects', async () => {
    vi.useFakeTimers();
    const sock = { sendMessage: vi.fn() };
    const staleValue = claimGameSessionValue('mathGame', {
      active: true,
      roundToken: 'before-reconnect'
    });
    let release;
    let writeResult;
    scheduleGameSessionCallback(sock, async () => {
      await new Promise(resolve => { release = resolve; });
      expect(await isOutboundScopeCurrent()).toBe(false);
      writeResult = await store.saveSettingVerified(
        'game-callback-fence-test@g.us',
        'mathGame',
        staleValue
      );
    }, 10);

    await vi.advanceTimersByTimeAsync(10);
    rotateGameSessionRuntime('test-reconnect');
    release();
    await vi.advanceTimersByTimeAsync(0);

    expect(writeResult).toBe(false);
  });
});
