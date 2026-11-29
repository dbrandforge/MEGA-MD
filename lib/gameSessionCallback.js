import { getGameSessionRuntimeId } from './gameSessionRuntime.js';
import { runWithOutboundGuard } from './messageScopedSocket.js';

/**
 * Schedule a game-owned continuation against the WhatsApp/game runtime that
 * created it. The guard is checked before callback work, before every outbound
 * send, and by the persistence layer before every setting write.
 *
 * Session-specific end/replacement tokens remain the responsibility of the
 * callback's domain checks; this helper adds the cross-game reconnect fence.
 */
export function scheduleGameSessionCallback(sock, callback, delayMs, {
  isCurrent = () => true,
  onFire = () => {},
  onError = error => console.error('[GAME] Delayed callback failed:', error?.stack || error)
} = {}) {
  if (!sock || typeof sock !== 'object') throw new TypeError('A socket is required');
  if (typeof callback !== 'function') throw new TypeError('A callback is required');
  if (typeof isCurrent !== 'function') throw new TypeError('isCurrent must be a function');

  const scheduledRuntimeId = getGameSessionRuntimeId();
  const isValid = async () => {
    if (getGameSessionRuntimeId() !== scheduledRuntimeId) return false;
    try { return Boolean(await isCurrent()); } catch { return false; }
  };

  const timer = setTimeout(() => {
    try { onFire(); } catch (error) { console.error('[GAME] Timer cleanup failed:', error); }
    runWithOutboundGuard(sock, isValid, async () => {
      if (!await isValid()) return false;
      return callback();
    }).catch(onError);
  }, Math.max(0, Number(delayMs) || 0));

  timer.unref?.();
  return timer;
}
