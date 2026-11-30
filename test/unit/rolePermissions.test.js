import { describe, expect, it } from 'vitest';
import { canRestrictedAdminUseCommand, canRestrictedCreatorUseCommand, canUseChatbotForRole, isGameCommand, resolveEffectiveRestrictedRole } from '../../lib/rolePermissions.js';

describe('restricted role precedence', () => {
    it('lets a higher restricted role override lower restricted roles', () => {
        expect(resolveEffectiveRestrictedRole({ restrictedCreator: true, restrictedAdmin: true })).toBe('restrictedCreator');
        expect(resolveEffectiveRestrictedRole({ restrictedAdmin: true, restrictedMember: true })).toBe('restrictedAdmin');
        expect(resolveEffectiveRestrictedRole({ restrictedMember: true })).toBe('restrictedMember');
        expect(resolveEffectiveRestrictedRole({})).toBeNull();
    });
});

describe('restricted role command boundaries', () => {
    it('recognizes regular games-category commands', () => {
        expect(isGameCommand({ command: 'trivia', category: 'games' })).toBe(true);
    });

    it('recognizes game-management commands explicitly marked outside the games category', () => {
        for (const command of ['hotseat', 'gamelock', 'gamerescue']) {
            expect(isGameCommand({ command, category: 'admin', gameCommand: true })).toBe(true);
        }
    });

    it('blocks PICK YOUR SIN administrative subcommands for restricted admins', () => {
        const pickSin = { command: 'picksin', category: 'games' };
        expect(canRestrictedAdminUseCommand(pickSin, 'picksin status')).toBe(true);
        for (const action of ['end', 'stop', 'resetday', 'resetcount', 'clearcount', 'resume', 'replace', 'cancel', 'endselection']) {
            expect(canRestrictedAdminUseCommand(pickSin, `picksin ${action} @user`)).toBe(false);
        }
        expect(canRestrictedAdminUseCommand({ command: 'chess', category: 'games' }, 'chess')).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'basket', category: 'games' }, 'basket list')).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'basket', category: 'games' }, 'basket reset')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'hotseat', category: 'admin', gameCommand: true }, 'hotseat end')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'hotseat', category: 'admin', gameCommand: true }, 'hotseat add @user')).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'endbasket', category: 'games' }, 'endbasket')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'endhotseat', category: 'games' }, 'endhotseat')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'endtod', category: 'games' }, 'endtod')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'gamelock', category: 'admin', gameCommand: true }, 'gamelock on')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'gamerescue', category: 'admin', gameCommand: true }, 'gamerescue replace @removed @replacement')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'hangman', category: 'games' }, 'hangman status')).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'hangman', category: 'games' }, 'hangman stop')).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'hangman', category: 'games' }, 'hangman end')).toBe(false);
        for (const command of ['wyr', 'trivia', 'math']) {
            expect(canRestrictedAdminUseCommand({ command, category: 'games' }, `${command} status`)).toBe(true);
            for (const action of ['stop', 'end']) {
                expect(canRestrictedAdminUseCommand({ command, category: 'games' }, `${command} ${action}`)).toBe(false);
            }
        }
        expect(canRestrictedAdminUseCommand({ command: 'mute', category: 'admin' }, 'mute @user')).toBe(false);
    });

    it('keeps chatbot access for restricted members/admins but denies it to restricted creators', () => {
        expect(canUseChatbotForRole('restrictedMember', false)).toBe(true);
        expect(canUseChatbotForRole('restrictedAdmin', false)).toBe(true);
        expect(canUseChatbotForRole('restrictedCreator', true)).toBe(false);
        expect(canUseChatbotForRole('normal', true)).toBe(true);
        expect(canUseChatbotForRole('normal', false)).toBe(false);
    });

    it('allows Restricted Admins to manage Restricted Members but not higher roles', () => {
        expect(canRestrictedAdminUseCommand({ command: 'restrictmember', category: 'admin' })).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'unrestrictmember', category: 'admin' })).toBe(true);
        expect(canRestrictedAdminUseCommand({ command: 'demote', category: 'admin' })).toBe(false);
        expect(canRestrictedAdminUseCommand({ command: 'restrictcreator', category: 'owner' })).toBe(false);
    });

    it('allows restricted creators to manage only lower restricted roles', () => {
        for (const command of ['restrictmember', 'unrestrictmember', 'demote']) {
            expect(canRestrictedCreatorUseCommand({ command, category: 'admin' })).toBe(true);
        }
        expect(canRestrictedCreatorUseCommand({ command: 'promote', category: 'admin' })).toBe(false);
        expect(canRestrictedCreatorUseCommand({ command: 'restrictcreator', category: 'owner' })).toBe(false);
    });

    it('does not grant restricted roles unrelated admin or root-only commands', () => {
        expect(isGameCommand({ command: 'groupmute', category: 'admin' })).toBe(false);
        expect(isGameCommand({ command: 'ranklock', category: 'owner', rootOnly: true })).toBe(false);
        expect(canRestrictedCreatorUseCommand({ command: 'mute', category: 'admin' })).toBe(true);
        expect(canRestrictedCreatorUseCommand({ command: 'unmute', category: 'admin' })).toBe(true);
        expect(canRestrictedCreatorUseCommand({ command: 'demote', category: 'admin' })).toBe(true);
    });
});
