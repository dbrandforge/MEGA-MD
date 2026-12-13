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
function unwrapQuotedContent(content) {
    let current = content;
    for (let depth = 0; depth < 8 && current; depth += 1) {
        const wrapper = current.ephemeralMessage || current.viewOnceMessage
            || current.viewOnceMessageV2 || current.viewOnceMessageV2Extension;
        if (!wrapper?.message) break;
        current = wrapper.message;
    }
    return current || {};
}
function getQuotedMessage(message) {
    const contextInfo = message.message?.extendedTextMessage?.contextInfo
        || message.message?.imageMessage?.contextInfo
        || message.message?.videoMessage?.contextInfo;
    return { quoted: contextInfo?.quotedMessage ? unwrapQuotedContent(contextInfo.quotedMessage) : null, contextInfo };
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
        const rawText = message.message?.conversation || message.message?.extendedTextMessage?.text || message.message?.imageMessage?.caption || message.message?.videoMessage?.caption || '';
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
            const mediaEntries = [
                ['imageMessage', 'image'],
                ['videoMessage', 'video'],
                ['documentMessage', 'document'],
                ['audioMessage', 'audio'],
                ['stickerMessage', 'sticker']
            ];
            if (replyMessage) {
                for (const [messageKey, mediaType] of mediaEntries) {
                    const mediaMessage = replyMessage[messageKey];
                    if (!mediaMessage) continue;
                    const filePath = await downloadMediaMessage(mediaMessage, mediaType);
                    const caption = ['image', 'video', 'document'].includes(mediaType)
                        ? `@all ${suppliedText || mediaMessage.caption || quotedText || '🔊 Everyone, please see this.'}`
                        : undefined;
                    const mediaPayload = {
                        [mediaType]: { url: filePath },
                        ...(caption ? { caption } : {}),
                        mentionAll: true,
                        ...channelInfo
                    };
                    await sock.sendMessage(chatId, mediaPayload, { quoted: message });
                    if (!caption) {
                        return sendGroupAll(sock, chatId, '👆 *Please see the media above.*', channelInfo, { quoted: message });
                    }
                    return;
                }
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
        const quotedText = getQuotedText(replyMessage);
        let tagText = args.slice(1).join(' ').trim();
        const commandMatch = rawText.match(/(?:^|\s)([.!/#]tag)\s+(ladies|lady|girls|women|female|females|guys|guy|men|male|males)\b/i);
        if (commandMatch) {
            const commandStart = commandMatch.index + commandMatch[0].lastIndexOf(commandMatch[1]);
            const commandEnd = commandMatch.index + commandMatch[0].length;
            const surroundingText = [rawText.slice(0, commandStart).trim(), rawText.slice(commandEnd).trim()].filter(Boolean).join(' ').trim();
            if (surroundingText) tagText = surroundingText;
        }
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
                messageContent = { text: [tagText || quotedText, mentionText].filter(Boolean).join('\n\n'), mentions: mentionedJidList, ...channelInfo };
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
