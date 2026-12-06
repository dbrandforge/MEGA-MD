import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getUserGender } from './gender.js';
import { filterParticipantsByGender } from '../lib/genderTagging.js';
import { sendGroupAll } from '../lib/groupMentions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
async function downloadMediaMessage(message, mediaType) {
    const stream = await downloadContentFromMessage(message, mediaType);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);
    const tempDir = path.join(__dirname, '../temp/');
    fs.mkdirSync(tempDir, { recursive: true });
    const filePath = path.join(tempDir, `${Date.now()}.${mediaType}`);
    fs.writeFileSync(filePath, buffer);
    return filePath;
}
function getQuotedMessage(message) {
    const contextInfo = message.message?.extendedTextMessage?.contextInfo
        || message.message?.imageMessage?.contextInfo
        || message.message?.videoMessage?.contextInfo;
    return { quoted: contextInfo?.quotedMessage, contextInfo };
}
function getQuotedText(quoted) {
    return quoted?.conversation || quoted?.extendedTextMessage?.text
        || quoted?.imageMessage?.caption || quoted?.videoMessage?.caption
        || quoted?.documentMessage?.caption || '';
}
function formatMentions(jids) {
    return jids.map(jid => `@${String(jid).split('@')[0].split(':')[0]}`).join(' ');
}

export default {
    command: 'tag',
    aliases: [],
    category: 'admin',
    description: 'Tag all members, or only members saved as ladies/guys',
    usage: '.tag [@all|ladies|guys] [message] or reply to a message',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const { chatId, channelInfo } = context;
        const requestedGender = (args[0] || '').toLowerCase();
        const genderAliases = {
            ladies: 'lady', lady: 'lady', girls: 'lady', women: 'lady', female: 'lady', females: 'lady',
            guys: 'guy', guy: 'guy', men: 'guy', male: 'guy', males: 'guy'
        };
        const gender = genderAliases[requestedGender] || null;
        const nativeAllRequested = !requestedGender || ['all', 'everyone', 'everybody', '@all'].includes(requestedGender);
        const { quoted: replyMessage, contextInfo } = getQuotedMessage(message);

        if (nativeAllRequested) {
            const announcementArgs = ['all', 'everyone', 'everybody', '@all'].includes(requestedGender) ? args.slice(1) : args;
            const suppliedText = announcementArgs.join(' ').trim();
            const quotedText = getQuotedText(replyMessage);
            const originalIsMedia = Boolean(replyMessage?.imageMessage || replyMessage?.videoMessage
                || replyMessage?.documentMessage || replyMessage?.audioMessage || replyMessage?.stickerMessage);
            if (replyMessage && originalIsMedia && typeof sock.copyNForward === 'function') {
                const forwarded = {
                    key: {
                        remoteJid: chatId,
                        id: contextInfo?.stanzaId,
                        participant: contextInfo?.participant,
                        fromMe: false
                    },
                    message: replyMessage,
                    messageTimestamp: contextInfo?.messageTimestamp
                };
                await sock.copyNForward(chatId, forwarded, true);
                return sendGroupAll(sock, chatId, suppliedText || '👆 *Please see the forwarded message above.*', channelInfo, { quoted: message });
            }
            const announcementText = suppliedText || quotedText || '🔊 *Hello Everyone!*';
            return sendGroupAll(sock, chatId, announcementText, channelInfo, { quoted: message });
        }

        if (requestedGender && !gender) {
            return sock.sendMessage(chatId, {
                text: 'Use *.tag ladies*, *.tag guys*, or *.tag @all*. Members without a saved gender are not included.',
                ...channelInfo
            }, { quoted: message });
        }

        const groupMetadata = await sock.groupMetadata(chatId);
        const participants = groupMetadata.participants || [];
        const mentionedJidList = await filterParticipantsByGender(
            participants,
            gender,
            userId => getUserGender(userId, sock)
        );
        if (!mentionedJidList.length) {
            return sock.sendMessage(chatId, {
                text: `No members with a saved gender of *${gender}* were found in this group.`,
                ...channelInfo
            }, { quoted: message });
        }

        const mentionText = formatMentions(mentionedJidList);
        const tagText = args.slice(1).join(' ').trim();
        const quotedText = getQuotedText(replyMessage);
        const captionWithMentions = [tagText || quotedText, mentionText].filter(Boolean).join('\n\n');
        if (replyMessage) {
            let messageContent = {};
            if (replyMessage.imageMessage) {
                const filePath = await downloadMediaMessage(replyMessage.imageMessage, 'image');
                messageContent = { image: { url: filePath }, caption: captionWithMentions, mentions: mentionedJidList, ...channelInfo };
            } else if (replyMessage.videoMessage) {
                const filePath = await downloadMediaMessage(replyMessage.videoMessage, 'video');
                messageContent = { video: { url: filePath }, caption: captionWithMentions, mentions: mentionedJidList, ...channelInfo };
            } else if (replyMessage.conversation || replyMessage.extendedTextMessage) {
                messageContent = { text: [quotedText, mentionText].filter(Boolean).join('\n\n'), mentions: mentionedJidList, ...channelInfo };
            } else if (replyMessage.documentMessage) {
                const filePath = await downloadMediaMessage(replyMessage.documentMessage, 'document');
                messageContent = { document: { url: filePath }, fileName: replyMessage.documentMessage.fileName, caption: captionWithMentions, mentions: mentionedJidList, ...channelInfo };
            }
            if (Object.keys(messageContent).length) {
                await sock.sendMessage(chatId, messageContent, { quoted: message });
            }
        } else {
            await sock.sendMessage(chatId, {
                text: [tagText || 'Tagged members:', mentionText].filter(Boolean).join('\n\n'),
                mentions: mentionedJidList,
                ...channelInfo
            }, { quoted: message });
        }
    }
};
