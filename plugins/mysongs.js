import { canonicalWhatsAppUserId } from '../lib/whatsappIdentity.js';
import { listGeneratedSongs, getGeneratedSong, getGeneratedSongAudio } from '../lib/musicLibrary.js';
import { isMusicGenerationInProgress } from '../lib/musicGeneration.js';

function formatDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return 'Date unknown';
    return new Intl.DateTimeFormat('en-NG', {
        timeZone: 'Africa/Lagos', day: '2-digit', month: 'short', year: 'numeric',
    }).format(date);
}

export default {
    command: 'mysongs',
    aliases: ['songlibrary', 'mysong'],
    category: 'music',
    description: 'List and replay your previously generated Forge Guard songs.',
    usage: '.mysongs | .mysongs <song ID>',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const isGroup = context.isGroup ?? chatId.endsWith('@g.us');
        if (isGroup) {
            return sock.sendMessage(chatId, {
                text: '🔒 Your saved-song library is private. Open Forge Guard in a direct message and use .mysongs there.',
            }, { quoted: message });
        }
        const rawSender = context.senderId || message.key.participant || chatId;
        let ownerId = rawSender;
        try { ownerId = await canonicalWhatsAppUserId(sock, rawSender) || rawSender; } catch {}
        const songId = String(args?.[0] || '').trim();

        try {
            if (songId) {
                const song = await getGeneratedSong(ownerId, songId);
                if (!song) {
                    return sock.sendMessage(chatId, {
                        text: 'I could not find that song in your personal library. Use .mysongs to see your saved song IDs.',
                    }, { quoted: message });
                }
                const audio = await getGeneratedSongAudio(song);
                return sock.sendMessage(chatId, {
                    audio,
                    mimetype: song.mimetype || 'audio/mpeg',
                    fileName: song.fileName || 'forge-guard-song.mp3',
                    ptt: false,
                    caption: '🎵 *' + song.title + '*\nSaved in your Forge Guard song library.',
                }, { quoted: message });
            }

            const songs = await listGeneratedSongs(ownerId, 10);
            if (!songs.length) {
                const pending = isMusicGenerationInProgress();
                return sock.sendMessage(chatId, {
                    text: pending
                        ? '🎵 A full song is still being generated. It will appear in your library automatically after the audio is completed and saved. Please check .mysongs again after the completion message.'
                        : '🎵 Your Forge Guard song library is empty for now. Successfully generated songs will be saved automatically.\n\nUse .mysongs to view your library and .mysongs <ID> to replay a saved track.',
                }, { quoted: message });
            }
            const lines = songs.map((song, index) =>
                (index + 1) + '. *' + song.title + '*\n   ID: ' + song.shortId
                + ' · ' + formatDate(song.createdAt) + ' · ' + Math.max(1, Math.round(Number(song.size || 0) / 1024 / 1024)) + ' MB'
            );
            return sock.sendMessage(chatId, {
                text: '🎵 *YOUR SAVED SONGS*\n\n' + lines.join('\n\n')
                    + '\n\nReplay any track with *.mysongs <ID>*. Your library is private to your WhatsApp account.',
            }, { quoted: message });
        } catch (error) {
            console.error('[Music Library] command failed:', String(error?.message || error).slice(0, 180));
            return sock.sendMessage(chatId, {
                text: '❌ I could not access your song library right now. Please try again shortly.',
            }, { quoted: message });
        }
    },
};
