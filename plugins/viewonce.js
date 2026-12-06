import { downloadContentFromMessage } from '@whiskeysockets/baileys';

function unwrapMessageContent(message) {
    let current = message;
    for (let depth = 0; depth < 8 && current; depth += 1) {
        const wrapper = current.ephemeralMessage
            || current.viewOnceMessage
            || current.viewOnceMessageV2
            || current.viewOnceMessageV2Extension
            || current.documentWithCaptionMessage;
        if (!wrapper?.message) break;
        current = wrapper.message;
    }
    return current || {};
}

async function streamToBuffer(message, mediaType) {
    const stream = await downloadContentFromMessage(message, mediaType);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

export default {
    command: 'viewonce',
    aliases: ['viewmedia', 'vv'],
    category: 'admin',
    description: 'Re-send a view-once image or video (Admins only)',
    usage: '.viewonce (reply to a view-once media)',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        try {
            const quotedRaw = message.message?.extendedTextMessage?.contextInfo?.quotedMessage
                || message.message?.imageMessage?.contextInfo?.quotedMessage
                || message.message?.videoMessage?.contextInfo?.quotedMessage;
            const quoted = unwrapMessageContent(quotedRaw);
            const image = quoted.imageMessage;
            const video = quoted.videoMessage;
            const isViewOnce = Boolean(image?.viewOnce || video?.viewOnce || quotedRaw?.viewOnceMessage
                || quotedRaw?.viewOnceMessageV2 || quotedRaw?.viewOnceMessageV2Extension);

            if (image && isViewOnce) {
                const buffer = await streamToBuffer(image, 'image');
                return sock.sendMessage(chatId, {
                    image: buffer,
                    fileName: 'media.jpg',
                    caption: image.caption || ''
                }, { quoted: message });
            }
            if (video && isViewOnce) {
                const buffer = await streamToBuffer(video, 'video');
                return sock.sendMessage(chatId, {
                    video: buffer,
                    fileName: 'media.mp4',
                    caption: video.caption || ''
                }, { quoted: message });
            }
            return sock.sendMessage(chatId, {
                text: '*Please reply directly to a view-once image or video.*'
            }, { quoted: message });
        } catch (error) {
            console.error('Error in viewonceCommand:', error);
            return sock.sendMessage(chatId, {
                text: '❌ Failed to retrieve the view-once media. Please try again later.'
            }, { quoted: message });
        }
    }
};
