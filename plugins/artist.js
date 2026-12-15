import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'artist', aliases: ['artists'], category: 'music', description: 'Search independent artists on Jamendo', usage: '.artist <artist name>', handler: createJamendoDiscoveryHandler('artist') };
