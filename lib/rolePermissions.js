export function isGameCommand(command) {
    return command?.gameCommand === true
        || String(command?.category || '').toLowerCase() === 'games';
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
