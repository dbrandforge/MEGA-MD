export function isGameCommand(command) {
    return command?.gameCommand === true
        || String(command?.category || '').toLowerCase() === 'games';
}

export function canRestrictedCreatorUseCommand(command) {
    return isGameCommand(command)
        || ['mute', 'unmute'].includes(String(command?.command || '').toLowerCase());
}
