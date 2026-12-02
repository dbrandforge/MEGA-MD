import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'snapchat',
    aliases: ["scspot","snapdl"],
    category: 'downloader',
    description: 'Download authorized public Snapchat media through the Forge Guard media worker',
    usage: '.snapchat <public link> --rights',
    handler: createCobaltMediaHandler(),
};
