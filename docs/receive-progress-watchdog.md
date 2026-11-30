# Progress-aware receive pending-notifications watchdog

## Problem (Jason production, 30 Nov 2026)

- Socket reports `open` but Baileys never gets `receivedPendingNotifications=true`.
- Offline queues of ~9,400–10,200 items are still draining when the fixed **8-minute** receive watchdog forces reconnect.
- Each reconnect restarts recovery, drives RSS toward the 512 MiB limit, and keeps CPU at the 0.15-core ceiling.
- Primary session writes (~439 keys, ~9 batches) take 85–90s; credentials must **not** be cleared.

## Fix

1. `lib/receivePendingNotificationsWatchdog.js` — progress-aware watchdog:
   - **Inactivity:** 4 minutes with no recovery progress → stall.
   - **Absolute max:** 20 minutes from arm → stall even with progress.
   - Progress (offline frames, `messages.upsert`) resets inactivity only.
   - `markDelivered()` on `receivedPendingNotifications=true`.

2. Wire into `index.js` by running:

```bash
node scripts/apply-receive-progress-watchdog.mjs
npm run test:unit -- test/unit/receivePendingNotificationsWatchdog.test.js
```

3. Do **not** deploy branch `forge/receive-progress-watchdog` (index.js was truncated in an incomplete push). Use **`forge/receive-progress-watchdog-v2`**.

## Session safety

No session wipe, no forced relink, no Mongo auth deletion. Auth write pacing is unchanged.
