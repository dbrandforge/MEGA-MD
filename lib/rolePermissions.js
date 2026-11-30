export function isGameCommand(command) {
    return command?.gameCommand === true
        || String(command?.category || '').toLowerCase() === 'games';
}

const RESTRICTED_GAME_ADMIN_ACTIONS = Object.freeze({
    picksin: new Set(['end', 'stop', 'resetday', 'resetcount', 'clearcount', 'resume', 'replace', 'cancel', 'endselection']),
    basket: new Set(['reset', 'clear']),
    hotseat: new Set(['end', 'resume']),
    endbasket: new Set(['endbasket']),
    endhotseat: new Set(['endhotseat']),
    endtod: new Set(['endtod']),
    gamelock: new Set(['gamelock']),
    gamerescue: new Set(['gamerescue']),
    hangman: new Set(['stop', 'end']),
    wyr: new Set(['stop', 'end']),
    trivia: new Set(['stop', 'end']),
    math: new Set(['stop', 'end'])
});

export function canRestrictedAdminUseCommand(command, rawText = '') {
    const commandName = String(command?.command || '').toLowerCase();
    if (['restrictmember', 'unrestrictmember'].includes(commandName)) return true;
    if (!isGameCommand(command)) return false;
    const name = String(command?.command || '').toLowerCase();
    const blockedActions = RESTRICTED_GAME_ADMIN_ACTIONS[name];
    if (!blockedActions) return true;
    if (blockedActions.has(name)) return false;
    const parts = String(rawText || '').trim().replace(/^\S+\s*/, '').trim().split(/\s+/);
    const action = String(parts[0] || '').toLowerCase();
    return !blockedActions.has(action);
}

export function canRestrictedCreatorUseCommand(command) {
    return isGameCommand(command)
        || ['mute', 'unmute', 'restrictmember', 'unrestrictmember', 'demote'].includes(String(command?.command || '').toLowerCase());
}

export function resolveEffectiveRestrictedRole({ restrictedCreator = false, restrictedAdmin = false, restrictedMember = false } = {}) {
    if (restrictedCreator) return 'restrictedCreator';
    if (restrictedAdmin) return 'restrictedAdmin';
    if (restrictedMember) return 'restrictedMember';
    return null;
}

export function canUseChatbotForRole(role, normalAccess = false) {
    if (role === 'restrictedCreator') return false;
    if (role === 'restrictedAdmin' || role === 'restrictedMember') return true;
    return Boolean(normalAccess);
}
