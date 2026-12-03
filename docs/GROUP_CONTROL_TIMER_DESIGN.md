# Group-control timer redesign

This design covers every timed group-control path, not only individual soft mutes.

## Control types in scope

1. Individual soft mute — participant-specific message deletion until expiry.
2. Timed group mute — group-wide announcement-only mode for a specified duration.
3. Quick lock — one-off lock with an optional future start, duration, automatic expiry and pending cancellation.
4. Recurring group lifecycle lock — daily schedule with manual override and independent activity/greeting delivery.

## Runtime contract

- Persist the control record before applying the WhatsApp group-setting change.
- Keep an in-memory registry keyed by group and control type (and participant for soft mutes).
- Use one cancellable one-shot timer for each pending transition.
- Every callback must validate the current persisted generation/record before changing WhatsApp state; replaced or cancelled timers must never execute stale work.
- Re-arm long deadlines safely when they exceed Node's maximum timeout.
- On startup/reconnect, restore pending timers from persisted records and process overdue deadlines.
- Manual unlock/cancel must supersede relevant timers and persist the override before attempting the external action.
- Never let an expiring timed mute or quick lock override a still-active recurring daily lock.
- If a WhatsApp update fails, retain retryable durable state; do not falsely mark the transition complete.
- Keep notification delivery idempotent/retryable and separate from the actual group-setting transition.
- Do not run per-member or per-group database reads on every inbound message for expiry enforcement.

## Interaction precedence

1. Explicit manual admin action is authoritative and records its override.
2. Active quick lock owns its one-off interval; recurring schedule must not prematurely unlock it.
3. Timed group mute owns its persisted interval, but expiry must preserve an active recurring daily lock.
4. Recurring daily lock applies only when no higher-priority active control or manual override supersedes it.
5. Individual soft mutes are independent of group-wide announcement mode.

## Scheduler separation

- Expiry/start deadlines use one-shot timers, not the recurring scheduler scan.
- The recurring scheduler remains responsible for calendar-based daily transitions and safety reconciliation.
- Birthday delivery, scheduled messages, daily lifecycle transitions and per-group timeout features must run in independent bounded lanes; one slow operation must not block all others.
- Group-level operations remain serialized per group to prevent contradictory lock/unlock writes, while unrelated groups can progress with bounded concurrency.

## Regression matrix

- Timed group mute expires exactly once and restores group sending when no daily lock is active.
- Timed group mute expiry preserves a currently active daily lock.
- Quick lock future start does not lock early; active duration starts only after WhatsApp confirms lock.
- Quick lock expiry does not override a daily lock or explicit admin override.
- Pending quick lock cancellation removes its timer; stale callbacks are harmless.
- Manual group unmute cancels/supersedes timed group mute expiry.
- Restart restores future timers and processes overdue deadlines without duplicate announcements.
- WhatsApp failures retain retryable state without falsely completing transitions.
- Soft-mute message enforcement uses memory-first participant state; restart restores individual expiry timers.
