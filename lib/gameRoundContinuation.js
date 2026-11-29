import { scheduleGameSessionCallback } from './gameSessionCallback.js';

export const GAME_NEXT_ROUND_DELAY_MS = 1800;

export function scheduleGameRoundContinuation({
  sock,
  chatId,
  roundToken,
  nextTimers,
  withChatLock,
  readGame,
  postNextQuestion,
  onError = error => console.error('[GAME] Next-round continuation failed:', error?.stack || error),
  delayMs = GAME_NEXT_ROUND_DELAY_MS
}) {
  const isCurrentRound = async () => {
    const latest = await readGame(chatId);
    return Boolean(latest && latest.roundToken === roundToken && latest.questionClosed && latest.active);
  };
  let timer;
  timer = scheduleGameSessionCallback(
    sock,
    () => withChatLock(chatId, async () => {
      if (!await isCurrentRound()) return false;
      const latest = await readGame(chatId);
      if (!latest || latest.roundToken !== roundToken || !latest.questionClosed || !latest.active) return false;
      await postNextQuestion(latest);
      return true;
    }),
    delayMs,
    {
      isCurrent: isCurrentRound,
      onError,
      onFire: () => { if (nextTimers.get(chatId) === timer) nextTimers.delete(chatId); }
    }
  );
  nextTimers.set(chatId, timer);
  return timer;
}
