import { runPartyGame } from '../lib/partyGames.js';

export default {
    command: 'pictionary',
    category: 'games',
    description: 'Timed drawing and guessing game using WhatsApp images.',
    usage: '.pictionary start | .pictionary join | .pictionary begin',
    groupOnly: false,
    cooldown: 1000,
    async handler(sock, message, args, context) {
        return runPartyGame('pictionary', sock, message, args, context);
    }
};
