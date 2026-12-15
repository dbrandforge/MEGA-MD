import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'discover', aliases: [], category: 'music', description: 'Discover popular independent Jamendo music', usage: '.discover [mood or genre]', handler: createJamendoDiscoveryHandler('discover') };
