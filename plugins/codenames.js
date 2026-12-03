import { runPartyGame } from '../lib/partyGames.js';

export default {
    command: 'codenames',
    category: 'games',
    description: 'Two-team word association and deduction game.',
    usage: '.codenames start | .codenames join | .codenames begin',
    groupOnly: false,
    cooldown: 1000,
    async handler(sock, message, args, context) {
        return runPartyGame('codenames', sock, message, args, context);
    }
};
