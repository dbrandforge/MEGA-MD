import {
    loadBirthdayRegistry,
    saveBirthdayRegistry,
    normalizeBirthdayUserId,
    findBirthdayRecordKey,
    parseBirthdayDate,
    formatBirthdayDate,
    refreshBirthdayCache,
    sendBirthdayGreetingsToUser
} from '../lib/birthdayService.js';

function cleanName(value, fallback) {
    return String(value || fallback || 'Member').replace(/[\r\n@]/g, ' ').trim().slice(0, 50) || 'Member';
}

async function senderIsGroupAdmin(sock, chatId, senderId, message) {
    if (!chatId?.endsWith('@g.us')) return false;
    try {
        const metadata = await sock.groupMetadata(chatId);
        const identities = new Set([
            normalizeBirthdayUserId(senderId),
            normalizeBirthdayUserId(message.key?.participant),
            normalizeBirthdayUserId(message.key?.participantAlt)
        ].filter(Boolean));
        return (metadata.participants || []).some(participant =>
            [participant.id, participant.phoneNumber, participant.lid]
                .filter(Boolean)
                .some(value => identities.has(normalizeBirthdayUserId(value))) && Boolean(participant.admin)
        );
    } catch (error) {
        console.error('[BIRTHDAY] Could not verify group admin:', error.message);
        return false;
    }
}

function birthdayHelp(isGroup) {
    return `🎂 *FORGE GUARD BIRTHDAYS*

• *.birthday 24/09* — register your birthday once
• *.birthday* — view your saved date
${isGroup ? '• *.birthday @member 24/09* — admin registers or changes a member\'s date\n• *.birthday wish @member* — send a greeting to every shared group and DM\n• *.birthday test @member* — test the group and DM greeting\n• *.birthday remove @member* — admin removes a registration' : '• Creators can register or change a member with *.birthday @member 24/09*'}

Your date is stored as day/month only. Members cannot change their own date after registration. Forge Guard sends the greeting to every group where the member and bot are both present, and also sends a DM.`;
}

export default {
    command: 'birthday',
    aliases: ['bday', 'birthdays'],
    category: 'general',
    description: 'Register and manage birthday greetings.',
    usage: '.birthday 24/09 | .birthday @member 24/09 | .birthday wish @member | .birthday test @member',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const senderId = context.senderId || message.key.participant || chatId;
        const isGroup = context.isGroup ?? chatId.endsWith('@g.us');
        const isCreatorOrBot = Boolean(context.isCreatorOrBot || message.key?.fromMe);
        const action = String(args?.[0] || '').toLowerCase();
        const mentioned = message.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
        const registry = await loadBirthdayRegistry();
        const ownKey = await findBirthdayRecordKey(sock, registry, senderId);
        const ownRecord = registry.users[ownKey];

        if (!action || action === 'help') {
            const text = ownRecord?.birthday
                ? `🎂 Your saved birthday is *${formatBirthdayDate(ownRecord.birthday)}*.\n\n${birthdayHelp(isGroup)}`
                : birthdayHelp(isGroup);
            return sock.sendMessage(chatId, { text, ...context.channelInfo }, { quoted: message });
        }

        if (action === 'wish' || action === 'test') {
            const targetJid = mentioned[0] || (!isGroup ? chatId : null);
            const authorized = isCreatorOrBot || await senderIsGroupAdmin(sock, chatId, senderId, message);
            if (!targetJid || !authorized) {
                return sock.sendMessage(chatId, {
                    text: 'Only a group admin or creator can use .birthday ' + action + ' @member. Mention the member to continue.',
                    ...context.channelInfo
                }, { quoted: message });
            }
            const targetKey = await findBirthdayRecordKey(sock, registry, targetJid);
            const targetRecord = registry.users[targetKey];
            if (!targetRecord?.birthday) {
                return sock.sendMessage(chatId, {
                    text: 'That member has no registered birthday yet. Register it first with .birthday @member DD/MM.',
                    ...context.channelInfo
                }, { quoted: message });
            }
            const result = await sendBirthdayGreetingsToUser(sock, targetJid, cleanName(targetRecord.name, targetKey), {
                groupId: action === 'test' && isGroup ? chatId : null,
                test: action === 'test'
            });
            return sock.sendMessage(chatId, {
                text: result.failed
                    ? '⚠️ Birthday ' + action + ' completed with ' + result.failed + ' delivery failure(s). Check the logs for failed destinations.'
                    : '✅ Birthday ' + action + ' sent: ' + result.groupsSent + ' group greeting(s), ' + result.dmsSent + ' DM greeting(s).',
                ...context.channelInfo
            }, { quoted: message });
        }

        if (action === 'remove') {
            if (!mentioned.length || (!isCreatorOrBot && !(await senderIsGroupAdmin(sock, chatId, senderId, message)))) {
                return sock.sendMessage(chatId, { text: 'Only a group admin, the creator or the bot can remove a birthday registration. Mention the member: *.birthday remove @member*.', ...context.channelInfo }, { quoted: message });
            }
            const targetKey = await findBirthdayRecordKey(sock, registry, mentioned[0]);
            if (!registry.users[targetKey]) {
                return sock.sendMessage(chatId, { text: 'I could not find a saved birthday for that member.', ...context.channelInfo }, { quoted: message });
            }
            delete registry.users[targetKey];
            await saveBirthdayRegistry(registry);
            await refreshBirthdayCache(sock).catch(error => console.error('[BIRTHDAY] Cache refresh failed:', error.message));
            return sock.sendMessage(chatId, { text: `✅ Birthday registration removed for @${mentioned[0].split('@')[0]}.`, mentions: [mentioned[0]], ...context.channelInfo }, { quoted: message });
        }

        // Admin/creator/bot may set or change another member's date.
        const dateInput = mentioned.length
            ? (args.find(value => /^(\d{1,2})[/.\-](\d{1,2})$/.test(value)) || '')
            : action;
        if (mentioned.length && !dateInput) {
            return sock.sendMessage(chatId, { text: 'Include the date after the mention. Example: *.birthday @member 24/09*.', ...context.channelInfo }, { quoted: message });
        }
        if (mentioned.length) {
            const authorized = isCreatorOrBot || await senderIsGroupAdmin(sock, chatId, senderId, message);
            if (!authorized) {
                return sock.sendMessage(chatId, { text: 'Only a group admin, the creator or the bot can change a registered birthday.', ...context.channelInfo }, { quoted: message });
            }
            const parsed = parseBirthdayDate(dateInput);
            if (!parsed) return sock.sendMessage(chatId, { text: 'Invalid date. Use DD/MM, for example *.birthday @member 24/09*.', ...context.channelInfo }, { quoted: message });
            const targetJid = mentioned[0];
            const targetKey = await findBirthdayRecordKey(sock, registry, targetJid);
            const record = registry.users[targetKey] || { userId: targetKey, name: cleanName('', targetKey), groups: {}, deliveries: {} };
            record.birthday = parsed;
            record.jid = targetJid;
            record.name = record.name || cleanName('', targetKey);
            if (!record.groups) record.groups = {};
            if (isGroup) record.groups[chatId] = targetJid;
            registry.users[targetKey] = record;
            await saveBirthdayRegistry(registry);
            await refreshBirthdayCache(sock).catch(error => console.error('[BIRTHDAY] Cache refresh failed:', error.message));
            await sock.sendMessage(chatId, { text: `✅ Birthday for @${targetJid.split('@')[0]} saved as *${formatBirthdayDate(parsed)}*.`, mentions: [targetJid], ...context.channelInfo }, { quoted: message });
            try { await sock.sendMessage(targetJid, { text: `🎂 Your birthday has been registered as *${formatBirthdayDate(parsed)}*. I’ll celebrate you in every shared group and in this DM.` }); }
            catch (error) { console.error('[BIRTHDAY] Registration DM confirmation failed:', error.message); }
            return;
        }

        const parsed = parseBirthdayDate(action);
        if (!parsed) {
            return sock.sendMessage(chatId, { text: birthdayHelp(isGroup) + '\n\nInvalid date. Use DD/MM, for example *.birthday 24/09*.', ...context.channelInfo }, { quoted: message });
        }
        if (ownRecord?.birthday && formatBirthdayDate(ownRecord.birthday) !== formatBirthdayDate(parsed)) {
            return sock.sendMessage(chatId, { text: `Your birthday is already saved as *${formatBirthdayDate(ownRecord.birthday)}*. Only a group admin, the creator or the bot can change it.`, ...context.channelInfo }, { quoted: message });
        }
        const record = ownRecord || { userId: ownKey, birthday: null, name: cleanName(message.pushName, ownKey), groups: {}, deliveries: {} };
        record.birthday = parsed;
        record.jid = isGroup ? (message.key?.participantAlt || message.key?.participant || senderId) : chatId;
        record.name = record.name || cleanName(message.pushName, ownKey);
        if (!record.groups) record.groups = {};
        if (isGroup) record.groups[chatId] = message.key?.participant || senderId;
        registry.users[ownKey] = record;
        await saveBirthdayRegistry(registry);
        await refreshBirthdayCache(sock).catch(error => console.error('[BIRTHDAY] Cache refresh failed:', error.message));
        const confirmation = `🎉 Your birthday is registered as *${formatBirthdayDate(parsed)}*. I’ll celebrate you in every group where you and Forge Guard are both present, and I’ll send you a DM too.`;
        await sock.sendMessage(chatId, { text: confirmation, ...context.channelInfo }, { quoted: message });
        if (isGroup) {
            try { await sock.sendMessage(record.jid, { text: confirmation }); }
            catch (error) { console.error('[BIRTHDAY] Registration DM confirmation failed:', error.message); }
        }
        return;
    }
};
