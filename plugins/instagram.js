import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'ig',
    aliases: ["instagram","igdl"],
    category: 'downloader',
    description: 'Download authorized public Instagram media through the Forge Guard media worker',
    usage: '.ig <public link> --rights',
    handler: createCobaltMediaHandler(),
};
