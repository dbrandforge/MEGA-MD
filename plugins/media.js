import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'media',
    aliases: ['download', 'dl'],
    category: 'downloader',
    description: 'Download media you own or are authorized to save from supported social platforms',
    usage: '.media <public link> --rights | .media audio <public link> --rights',
    handler: createCobaltMediaHandler(),
};
