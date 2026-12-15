import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'topmusic', aliases: ['trendingmusic'], category: 'music', description: 'Show Jamendo trending tracks', usage: '.topmusic [genre]', handler: createJamendoDiscoveryHandler('topmusic') };
