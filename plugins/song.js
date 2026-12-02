import { createAudiusMusicHandler } from '../lib/audiusMusic.js';

export default {
    command: 'song',
    aliases: ['mp3', 'audio'],
    category: 'music',
    description: 'Search and download artist-authorized music',
    usage: '.song <song or artist> | .song <number>',
    handler: createAudiusMusicHandler(),
};
