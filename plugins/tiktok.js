import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'tiktok',
    aliases: ["tt","ttdl"],
    category: 'downloader',
    description: 'Download authorized public TikTok media through the Forge Guard media worker',
    usage: '.tiktok <public link> --rights',
    handler: createCobaltMediaHandler(),
};
