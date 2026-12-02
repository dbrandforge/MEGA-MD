import axios from 'axios';

const YOUTUBE_HOSTS = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];
const isYouTubeUrl = value => {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' &&
            YOUTUBE_HOSTS.some(host => parsed.hostname === host || parsed.hostname.endsWith('.' + host));
    } catch {
        return false;
    }
};

export default {
    command: 'video',
    aliases: ['yt', 'youtube'],
    category: 'search',
    description: 'Search YouTube and share official video links',
    usage: '.video <search terms or YouTube URL>',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const query = args.join(' ').trim();
        if (!query) {
            return sock.sendMessage(chatId, {
                text: 'Use .video <search terms> or send a YouTube URL. Forge Guard shares official YouTube links; it does not extract audio or video.'
            }, { quoted: message });
        }

        if (isYouTubeUrl(query)) {
            return sock.sendMessage(chatId, {
                text: '▶️ YouTube link:\n' + query
            }, { quoted: message });
        }

        const apiKey = process.env.YOUTUBE_API_KEY;
        if (!apiKey) {
            const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
            return sock.sendMessage(chatId, {
                text: '🔎 Open this YouTube search:\n' + searchUrl + '\n\nFor in-chat search results, configure a YouTube Data API key. This feature does not download YouTube media.'
            }, { quoted: message });
        }

        try {
            const { data } = await axios.get('https://www.googleapis.com/youtube/v3/search', {
                params: {
                    part: 'snippet',
                    type: 'video',
                    maxResults: 5,
                    q: query,
                    key: apiKey,
                },
                timeout: 12000,
                maxContentLength: 1024 * 1024,
            });
            const items = Array.isArray(data?.items) ? data.items : [];
            if (!items.length) {
                return sock.sendMessage(chatId, { text: 'No YouTube results found.' }, { quoted: message });
            }
            const lines = items.map((item, index) => {
                const id = item.id?.videoId;
                const title = String(item.snippet?.title || 'Untitled').replace(/[\\r\\n]/g, ' ').slice(0, 100);
                return id ? (index + 1) + '. ' + title + '\nhttps://www.youtube.com/watch?v=' + id : '';
            }).filter(Boolean);
            return sock.sendMessage(chatId, {
                text: '▶️ *YouTube results*\n\n' + lines.join('\n\n')
            }, { quoted: message });
        } catch (error) {
            console.error('[youtube-search] request failed:', error.message);
            return sock.sendMessage(chatId, {
                text: 'YouTube search is temporarily unavailable. Try the direct YouTube search link instead.'
            }, { quoted: message });
        }
    },
};
