import { createAudiusMusicHandler } from '../lib/audiusMusic.js';

export default {
    command: 'play',
    aliases: ['plays', 'music'],
    category: 'music',
    description: 'Search downloadable tracks in the open music catalogue',
    usage: '.play <song or artist> | .play <number>',
    handler: createAudiusMusicHandler(),
};
