const JAMENDO_TRACKS = 'https://api.jamendo.com/v3.0/tracks/';

async function findDownloadableTrack(query) {
    const clientId = String(process.env.JAMENDO_CLIENT_ID || '').trim();
    if (!clientId) throw new Error('Artist-authorized music downloads are not configured yet. A free Jamendo developer client ID is required.');
    const params = {
        client_id: clientId,
        format: 'json',
        limit: '5',
        include: 'licenses',
        audioformat: 'mp32',
        audiodlformat: 'mp32',
        type: 'single albumtrack'
    };
    if (/^\d+$/.test(query)) params.id = query;
    else params.search = query;

    const url = new URL(JAMENDO_TRACKS);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Music catalogue returned HTTP ' + response.status);
    const payload = await response.json();
    const track = (payload.results || []).find(item => item.audiodownload_allowed === true && item.audiodownload);
    if (!track) throw new Error('No artist-authorized download is available for that track.');
    return track;
}

export default {
    command: 'song',
    aliases: ['mp3', 'audio'],
    category: 'music',
    description: 'Download music that its artist has explicitly made downloadable',
    usage: '.song <Jamendo track ID or title>',
    cooldown: 8000,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const query = args.join(' ').trim();
        if (!query) {
            return sock.sendMessage(chatId, {
                text: '*Song Download*\n\n.song <Jamendo track ID or title>\nSearch first with .play <title or artist>.'
            }, { quoted: message });
        }

        try {
            await sock.sendMessage(chatId, { text: '🎧 Checking the artist’s download permission...' }, { quoted: message });
            const track = await findDownloadableTrack(query);
            const cleanTitle = String(track.name || 'track').replace(/[\\/:*?"<>|]/g, '').slice(0, 80);
            const artist = String(track.artist_name || 'Unknown artist');
            const caption = [
                '🎵 *' + cleanTitle + '*',
                '👤 ' + artist,
                track.album_name ? '💿 ' + track.album_name : '',
                track.license_ccurl ? '📄 License: ' + track.license_ccurl : '',
                'Source: Jamendo'
            ].filter(Boolean).join('\n');

            await sock.sendMessage(chatId, {
                audio: { url: track.audiodownload },
                mimetype: 'audio/mpeg',
                fileName: cleanTitle + '.mp3',
                ptt: false,
                contextInfo: {
                    externalAdReply: {
                        title: cleanTitle,
                        body: artist + ' • Jamendo',
                        sourceUrl: track.shareurl || 'https://www.jamendo.com/'
                    }
                }
            }, { quoted: message });
            return sock.sendMessage(chatId, { text: caption }, { quoted: message });
        } catch (error) {
            console.error('[song] download failed:', error.message);
            return sock.sendMessage(chatId, {
                text: '❌ ' + error.message
            }, { quoted: message });
        }
    }
};
