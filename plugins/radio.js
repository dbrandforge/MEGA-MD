import { createJamendoDiscoveryHandler } from '../lib/jamendoDiscovery.js';

export default { command: 'radio', aliases: [], category: 'music', description: 'Browse Jamendo radio stations', usage: '.radio [station keyword]', handler: createJamendoDiscoveryHandler('radio') };
