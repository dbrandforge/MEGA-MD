import { createQasimMediaHandler } from '../lib/qasimMedia.js';

export default {
    command: 'media',
    aliases: ['download', 'dl'],
    category: 'downloader',
    description: 'Download authorized public X/Twitter media',
    usage: '.media <public X/Twitter link> --rights',
    handler: createQasimMediaHandler(),
};
