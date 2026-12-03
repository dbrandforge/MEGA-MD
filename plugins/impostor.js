import { runPartyGame } from '../lib/partyGames.js';

export default {
    command: 'impostor',
    category: 'games',
    description: 'Secret-word social deduction with clues and voting.',
    usage: '.impostor start | .impostor join | .impostor begin',
    groupOnly: false,
    cooldown: 1000,
    async handler(sock, message, args, context) {
        return runPartyGame('impostor', sock, message, args, context);
    }
};
