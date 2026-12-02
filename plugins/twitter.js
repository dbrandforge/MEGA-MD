import { createCobaltMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'twitter',
    aliases: ["xtweet","tweetdl","twitterdl"],
    category: 'downloader',
    description: 'Download authorized public X/Twitter media through the Forge Guard media worker',
    usage: '.twitter <public link> --rights',
    handler: createCobaltMediaHandler(),
};
