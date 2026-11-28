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
    Promise.resolve(withChatLock(chatId, async () => {
      const latest = await readGame(chatId);
      if (!latest || latest.roundToken !== roundToken || !latest.questionClosed || !latest.active) return false;
      await postNextQuestion(latest);
      return true;
    })).catch(onError);
  }, delayMs);
  nextTimers.set(chatId, timer);
  timer.unref?.();
  return timer;
}
