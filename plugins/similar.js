import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'similar', aliases: ['similarmusic'], category: 'music', description: 'Find music similar to a Jamendo track', usage: '.similar <song or artist>', handler: createJamendoDiscoveryHandler('similar') };
