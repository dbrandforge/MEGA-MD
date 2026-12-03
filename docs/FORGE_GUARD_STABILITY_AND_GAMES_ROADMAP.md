# Forge Guard — Stability and Multiplayer Games Roadmap

## Objective

Improve runtime responsiveness and reliability before expanding the group-games experience. All work is developed on a feature branch and reviewed before any production merge or deployment.

## Workstream 1 — Runtime performance and reliability

- [ ] Trace repeated Baileys Signal session writes and distinguish actual key changes from unchanged rewrites.
- [ ] Preserve MongoDB primary and backup durability, write-behind behaviour, and single-writer lease semantics while reducing redundant serialization, hashing and writes.
- [ ] Profile scheduler tasks individually; isolate slow jobs so one long task does not block unrelated scheduled work.
- [ ] Review per-chat inbound queue fairness, backpressure, command execution and outbound send latency.
- [ ] Add regression coverage and focused telemetry for queue wait, handler duration, scheduler duration, memory and auth persistence volume.

## Workstream 2 — Soft-mute lifecycle

- [ ] Make an in-memory active-mute registry the hot-path source of truth.
- [ ] Persist each mute's group, canonical participant, expiry and metadata for restart recovery.
- [ ] Arm one one-shot timer per active mute; do not poll groups or query MongoDB on every message.
- [ ] On expiry, atomically clear the active state, execute expiry handling and announce the unmute.
- [ ] Restore pending timers at startup; safely handle long timer ranges, stale callbacks, replacement mutes, manual unmute, duplicate expiry and process restarts.
- [ ] Retain identity normalization and durable retry for expiry announcements.

## Workstream 3 — Multiplayer Scrabble

- [ ] Replace the current two-player-only assumptions with a shared match model supporting multiple players on one board.
- [ ] Give every participant a private rack and maintain individual cumulative scores.
- [ ] Serialize turn mutations per match and preserve word validation, cross-words, premium squares, blanks, exchanges, passes and end-game scoring.
- [ ] Support ties, multiple independent concurrent rooms, idempotent actions, inactivity handling and restart recovery.
- [ ] Add engine and command-handler tests before enabling multiplayer in groups.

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
