import { createQasimMediaHandler } from '../lib/cobaltMedia.js';

export default {
    command: 'twitter',
    aliases: ["xtweet","tweetdl","twitterdl"],
    category: 'downloader',
    description: 'Download authorized public X/Twitter media through QasimDev',
    usage: '.twitter <public X/Twitter link> --rights',
    handler: createQasimMediaHandler(),
};
