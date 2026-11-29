import { runWithOutboundGuard } from './messageScopedSocket.js';

export const GAME_NEXT_ROUND_DELAY_MS = 1800;

export function scheduleGameRoundContinuation({
  chatId,
  roundToken,
  nextTimers,
  withChatLock,
  readGame,
  postNextQuestion,
  onError = error => console.error('[GAME] Next-round continuation failed:', error?.stack || error),
  delayMs = GAME_NEXT_ROUND_DELAY_MS
}) {
  let timer;
  timer = setTimeout(() => {
    if (nextTimers.get(chatId) === timer) nextTimers.delete(chatId);
    const isCurrentRound = async () => {
      const latest = await readGame(chatId);
      return Boolean(latest && latest.roundToken === roundToken && latest.questionClosed && latest.active);
    };
    runWithOutboundGuard(
      // The callback is fenced to the socket captured by the game scheduler.
      // It never follows a global socket reference after reconnect.
      arguments[0].sock,
      isCurrentRound,
      () => withChatLock(chatId, async () => {
        if (!await isCurrentRound()) return false;
        const latest = await readGame(chatId);
        if (!latest || latest.roundToken !== roundToken || !latest.questionClosed || !latest.active) return false;
        await postNextQuestion(latest);
        return true;
      })
    ).catch(onError);
  }, delayMs);
  nextTimers.set(chatId, timer);
  timer.unref?.();
  return timer;
}
