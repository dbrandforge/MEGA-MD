import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'fb',
    aliases: ["facebook","fbdl"],
    category: 'downloader',
    description: 'Download authorized public Facebook media through the Forge Guard media worker',
    usage: '.fb <public link> --rights',
    handler: createCobaltMediaHandler(),
};
