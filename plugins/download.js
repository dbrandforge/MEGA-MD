import { requestCobaltDownload } from '../lib/cobaltMedia.js';

const pendingRequests = new Map();
const CONFIRM_TTL_MS = 3 * 60 * 1000;

function requestKey(context, message) {
    const sender = context.senderId || message.key.participant || message.key.remoteJid;
    return String(context.chatId || message.key.remoteJid) + ':' + sender;
}

export default {
    command: 'download',
    aliases: ['dl', 'media'],
    category: 'downloader',
    description: 'Download permitted public media from supported platforms',
    usage: '.download <public link> [audio|video]',
    cooldown: 5000,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const key = requestKey(context, message);
        const action = String(args[0] || '').toLowerCase();

        if (action === 'cancel') {
            pendingRequests.delete(key);
            return sock.sendMessage(chatId, { text: '🛑 Download request cancelled.' }, { quoted: message });
        }

        if (action === 'confirm') {
            const pending = pendingRequests.get(key);
            if (!pending || Date.now() - pending.createdAt > CONFIRM_TTL_MS) {
                pendingRequests.delete(key);
                return sock.sendMessage(chatId, {
                    text: '⌛ That confirmation has expired. Send the media link again.'
                }, { quoted: message });
            }
            pendingRequests.delete(key);
            await sock.sendMessage(chatId, {
                text: '⏳ Checking the source and preparing your media...'
            }, { quoted: message });
            try {
                const result = await requestCobaltDownload(pending.url, pending.mode);
                if (result.status === 'picker') {
                    const lines = result.items.map((item, index) => (index + 1) + '. ' + item.type + ': ' + item.url);
                    return sock.sendMessage(chatId, {
                        text: lines.length
                            ? '📦 This post contains multiple media items. Open the individual links:\n\n' + lines.join('\n')
                            : '❌ No downloadable media was returned.'
                    }, { quoted: message });
                }

                const filename = String(result.filename || 'media').replace(/[\\/:*?"<>|]/g, '').slice(0, 90);
                if (pending.mode === 'audio') {
                    return sock.sendMessage(chatId, {
                        audio: { url: result.url },
                        mimetype: 'audio/mpeg',
                        fileName: filename.toLowerCase().endsWith('.mp3') ? filename : filename + '.mp3'
                    }, { quoted: message });
                }
                return sock.sendMessage(chatId, {
                    video: { url: result.url },
                    caption: '✅ ' + filename
                }, { quoted: message });
            } catch (error) {
                return sock.sendMessage(chatId, {
                    text: '❌ Download failed: ' + error.message
                }, { quoted: message });
            }
        }

        const raw = args[0] || '';
        const modeArg = String(args[1] || 'video').toLowerCase();
        const mode = modeArg === 'audio' || modeArg === 'mp3' ? 'audio' : 'video';
        if (!raw) {
            return sock.sendMessage(chatId, {
                text: [
                    '*Forge Guard Media Downloader*',
                    '',
                    '.download <link> [audio|video]',
                    '.download confirm',
                    '.download cancel',
                    '',
                    'Supports public links from selected platforms including TikTok, Instagram, Facebook, X, SoundCloud, Reddit, Pinterest, Snapchat and Vimeo.',
                    'YouTube search and sharing are supported; automated YouTube extraction is disabled.',
                    '',
                    'Before processing, Forge Guard asks you to confirm that you own the content or have permission to download it.'
                ].join('\n')
            }, { quoted: message });
        }

        const url = raw.trim();
        if (!/^https:\/\//i.test(url)) {
            return sock.sendMessage(chatId, {
                text: 'Send one public HTTPS link. Add audio or video after it if you want a specific format.'
            }, { quoted: message });
        }

        pendingRequests.set(key, { url, mode, createdAt: Date.now() });
        return sock.sendMessage(chatId, {
            text: [
                '⚠️ *Permission check*',
                '',
                'Confirm that you own this media or have the rights and permission required to download and reuse it.',
                '',
                'Reply .download confirm to proceed, or .download cancel to stop.',
                'This request expires in 3 minutes.'
            ].join('\n')
        }, { quoted: message });
    }
};
