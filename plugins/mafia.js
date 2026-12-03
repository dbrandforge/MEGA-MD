import { runPartyGame } from '../lib/partyGames.js';

export default {
    command: 'mafia',
    category: 'games',
    description: 'Hidden-role social deduction with night actions and voting.',
    usage: '.mafia start | .mafia join | .mafia begin',
    groupOnly: false,
    cooldown: 1000,
    async handler(sock, message, args, context) {
        return runPartyGame('mafia', sock, message, args, context);
    }
};
