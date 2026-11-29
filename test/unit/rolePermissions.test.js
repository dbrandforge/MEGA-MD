import { describe, expect, it } from 'vitest';
import { canRestrictedCreatorUseCommand, isGameCommand } from '../../lib/rolePermissions.js';

describe('restricted role command boundaries', () => {
    it('recognizes regular games-category commands', () => {
        expect(isGameCommand({ command: 'trivia', category: 'games' })).toBe(true);
    });

    it('recognizes game-management commands explicitly marked outside the games category', () => {
        for (const command of ['hotseat', 'gamelock', 'gamerescue']) {
            expect(isGameCommand({ command, category: 'admin', gameCommand: true })).toBe(true);
        }
    });

    it('does not grant restricted roles unrelated admin or root-only commands', () => {
        expect(isGameCommand({ command: 'groupmute', category: 'admin' })).toBe(false);
        expect(isGameCommand({ command: 'ranklock', category: 'owner', rootOnly: true })).toBe(false);
        expect(canRestrictedCreatorUseCommand({ command: 'mute', category: 'admin' })).toBe(true);
        expect(canRestrictedCreatorUseCommand({ command: 'unmute', category: 'admin' })).toBe(true);
        expect(canRestrictedCreatorUseCommand({ command: 'demote', category: 'admin' })).toBe(false);
    });
});
