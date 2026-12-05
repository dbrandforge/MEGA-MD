import { runPartyGame } from '../lib/partyGames.js';

export default {
    command: 'familyfeud',
    category: 'games',
    description: 'Team survey-answer game with strikes and points.',
    usage: '.familyfeud start | .familyfeud join <code> red|blue | .familyfeud begin',
    groupOnly: true,
    cooldown: 1000,
    async handler(sock, message, args, context) {
        return runPartyGame('familyfeud', sock, message, args, context);
    }
};
