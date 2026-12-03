# Forge Guard — Stability and Multiplayer Games Roadmap

## Objective

Improve runtime responsiveness and reliability before expanding the group-games experience. All work is developed on a feature branch and reviewed before any production merge or deployment.

## Workstream 1 — Runtime performance and reliability

- [x] Add aggregate reconciliation telemetry to distinguish unchanged persisted/in-flight/deferred keys from genuinely changed session values without logging key identifiers. Production evidence is still required before changing persistence policy.
- [x] Preserve MongoDB primary and backup durability and single-writer lease checks; all MongoDB authentication reads and writes use one process-wide serialized IO lane, bounded to 50 records per batch with a mandatory 250 ms minimum gap. This covers Signal keys, session snapshots, manifests, leadership leases, restore cursors and batched auth-document deletion. Existing Signal sessions retain the 12-second write-behind window, and primary plus recovery writes must both succeed before a batch is acknowledged.
- [x] Split scheduled messages, birthdays and group lifecycle into independent single-flight lanes; group work is bounded to three concurrent groups. Continue measuring each lane in production.
- [x] Reviewed the per-chat queue: FIFO per chat, fair ready-chat scheduling, four concurrent chats and bounded per-chat/global backlog. Added short-lived access and Hangman state caches to reduce repeated Mongo reads. Outbound send latency still needs measurement.
- [x] Auth reconciliation telemetry and regression tests cover unchanged/in-flight/deferred keys, newest-write preservation, backup failure and paced batching. Queue/handler/scheduler duration and memory telemetry still need production measurement.

## Workstream 2 — Soft-mute lifecycle

- [x] Preserve the existing memory-first active-mute cache and use the shared one-shot timer registry for individual expiry.
- [x] Persist each mute's group, canonical participant, expiry and metadata for restart recovery.
- [x] Individual soft mute and timed group mute use one-shot expiry timers; expiry is not discovered by periodic group scans.
- [x] On expiry, clear the active record, update the active count and persist a pending expiry notice before delivery; pending notices retry and restore after restart.
- [x] One-shot timer registry supports replacement, cancellation, long deadlines and callback isolation; soft-mute and timed group-mute timers are restored at startup. Manual override and cross-control precedence are integrated.
- [x] Retain LID/PN identity normalization and durable retry for expiry announcements.

## Workstream 3 — Multiplayer Scrabble

- [x] Shared Scrabble engine supports 2–4 players on one board; invitation lobbies wait for all invited players.
- [x] Each participant receives a private rack and maintains an individual score.
- [x] Per-group Scrabble command queue serializes mutations; existing validation, cross-words, premium squares, blanks, exchanges and scoring are preserved with multiplayer turn rotation.
- [x] Tie-aware scoring, existing 48-hour inactivity closure and persisted match recovery remain. Multiplayer engine tests added; command idempotency and explicit multi-room isolation tests remain.
- [ ] Engine and registration tests added. Add full command-handler and end-to-end multiplayer tests before enabling the feature in production groups.

## Workstream 4 — Five new multiplayer games

### Family Feud
- Team registration, host/round lifecycle, survey answers, strikes, scoring and winner determination.

### Mafia / Werewolf
- Private role assignment, day/night phases, discussion, voting, elimination, role abilities and faction win conditions.

### Codenames
- Two teams, private spymaster roles, clue and guess turns, neutral/assassin outcomes and team scoring.

### Impostor
- Private word assignment, clue rounds, discussion, voting, reveal and impostor win conditions.

### Pictionary
- Drawing submission (WhatsApp image-based first implementation), timed guessing, round rotation and points.

### Shared requirements
- Independent game rooms and concurrent matches.
- Bounded timers and deterministic turn/phase transitions.
- Restart recovery where game state requires it.
- Duplicate-action/idempotency protection.
- Player registration, removal, disconnect and inactivity handling.
- Clear command help and discovery through `.games`.

## Current implementation status

The branch now contains the shared one-shot timer registry, per-group control serialization, timed group-mute and quick-lock deadlines, isolated scheduler lanes, Hangman/game-access hot-path caches, aggregate auth-key reconciliation telemetry, multiplayer Scrabble (2–4 players), and initial command implementations for all five new games. The five game commands have persisted room state, group-level serialization, private role/word delivery and recovery commands where relevant, player leave/host removal, 12-hour inactive-room expiry, and Pictionary round timer recovery. They are initial playable implementations, not yet production-ready: Mafia and Impostor now prevent repeat ballots and resolve tied/deadlocked voting; departed-player ballots are removed. Richer Mafia/Werewolf phase UX, disconnect handling, complete per-game transition coverage, and full end-to-end tests remain open.

No production merge, deploy, WhatsApp relink or auth reset has been performed.

## Delivery order

1. Runtime stability and performance.
2. Soft-mute lifecycle redesign.
3. Multiplayer Scrabble.
4. Family Feud, Mafia/Werewolf, Codenames, Impostor and Pictionary.

Build only the shared multiplayer primitives that are justified by the existing code and these game requirements; avoid premature framework abstraction.

## Production safeguards

- Preserve the currently working WhatsApp connection and authentication credentials.
- No uncontrolled relink, auth/session reset, Render setting change, merge to the production branch or deployment without explicit approval.
- Avoid paid APIs and new paid dependencies.
- Validate with focused tests and a reviewable pull request before production rollout.
