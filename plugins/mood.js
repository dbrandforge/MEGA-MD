import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'mood', aliases: ['musicmood'], category: 'music', description: 'Find music by mood or genre', usage: '.mood <mood or genre>', handler: createJamendoDiscoveryHandler('mood') };
