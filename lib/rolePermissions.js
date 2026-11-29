export function isGameCommand(command) {
    return command?.gameCommand === true
        || String(command?.category || '').toLowerCase() === 'games';
}

const RESTRICTED_GAME_ADMIN_ACTIONS = new Set([
    'end', 'stop', 'resetday', 'resetcount', 'clearcount',
    'resume', 'replace', 'cancel', 'endselection'
]);

export function canRestrictedAdminUseCommand(command, rawText = '') {
    if (!isGameCommand(command)) return false;
    if (String(command?.command || '').toLowerCase() !== 'picksin') return true;
    const parts = String(rawText || '').trim().replace(/^\S+\s*/, '').trim().split(/\s+/);
    const action = String(parts[0] || '').toLowerCase();
    return !RESTRICTED_GAME_ADMIN_ACTIONS.has(action);
}

const RESTRICTED_GAME_ADMIN_ACTIONS = new Set([
    'end', 'stop', 'resetday', 'resetcount', 'clearcount',
    'resume', 'replace', 'cancel', 'endselection'
]);

export function canRestrictedAdminUseCommand(command, rawText = '') {
    if (!isGameCommand(command)) return false;
    if (String(command?.command || '').toLowerCase() !== 'picksin') return true;
    const parts = String(rawText || '').trim().replace(/^\S+\s*/, '').trim().split(/\s+/);
    const action = String(parts[0] || '').toLowerCase();
    return !RESTRICTED_GAME_ADMIN_ACTIONS.has(action);
}

export function canRestrictedCreatorUseCommand(command) {
    return isGameCommand(command)
        || ['mute', 'unmute'].includes(String(command?.command || '').toLowerCase());
}

export function canUseChatbotForRole(role, normalAccess = false) {
    if (role === 'restrictedCreator') return false;
    if (role === 'restrictedAdmin' || role === 'restrictedMember') return true;
    return Boolean(normalAccess);
}
