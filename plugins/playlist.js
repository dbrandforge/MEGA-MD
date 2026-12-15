import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'playlist', aliases: ['playlists'], category: 'music', description: 'Search public Jamendo playlists', usage: '.playlist <keyword>', handler: createJamendoDiscoveryHandler('playlist') };
