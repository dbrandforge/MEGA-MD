import { fileURLToPath } from 'url';
import { dirname } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import store from './lightweight_store.js';
import isAdmin from './isAdmin.js';
async function loadAntibadwordConfig(groupId) {
    try {
        // lightweight_store owns backend selection (Mongo/Postgres/MySQL/SQLite/file).
        // Reading a separate legacy JSON file here made the command's saved settings
        // invisible to detection on non-DB deployments.
        const result = await store.getSettingResult(groupId, 'antibadword');
        if (!result?.ok) throw new Error('Anti-badword configuration could not be read.');
        return result.found && result.value ? result.value : {};
    } catch (error) {
        console.error('❌ Error loading antibadword config:', error.message);
        throw error;
    }
}
async function setAntiBadword(chatId, type, action) {
    try {
        return await store.saveSettingVerified(chatId, 'antibadword', {
            enabled: true,
            action,
            type
        });
    }
    catch (error) {
        console.error('Error setting antibadword:', error);
        return false;
    }
}
async function getAntiBadword(chatId, _type) {
    try {
        const result = await store.getSettingResult(chatId, 'antibadword');
        if (!result?.ok) throw new Error('Anti-badword configuration could not be read.');
        return result.found ? result.value : null;
    }
    catch (error) {
        console.error('Error getting antibadword:', error);
        throw error;
    }
}
async function removeAntiBadword(chatId) {
    try {
        return await store.saveSettingVerified(chatId, 'antibadword', {
            enabled: false,
            action: null,
            type: null
        });
    }
    catch (error) {
        console.error('Error removing antibadword:', error);
        return false;
    }
}
async function incrementWarningCount(chatId, userId) {
    try {
        const warningsKey = `antibadword_warnings`;
        const read = await store.getSettingResult(chatId, warningsKey);
        if (!read?.ok) throw new Error('Anti-badword warning counters could not be read.');
        const warnings = read.found && read.value && typeof read.value === 'object' ? read.value : {};
        if (!warnings[userId]) {
            warnings[userId] = 0;
        }
        warnings[userId]++;
        if (!await store.saveSettingVerified(chatId, warningsKey, warnings)) throw new Error('Anti-badword warning counters could not be persisted.');
        return warnings[userId];
    }
    catch (error) {
        console.error('Error incrementing warning count:', error);
        throw error;
    }
}
async function resetWarningCount(chatId, userId) {
    try {
        const warningsKey = `antibadword_warnings`;
        const read = await store.getSettingResult(chatId, warningsKey);
        if (!read?.ok) throw new Error('Anti-badword warning counters could not be read.');
        const warnings = read.found && read.value && typeof read.value === 'object' ? read.value : {};
        if (warnings[userId]) {
            delete warnings[userId];
            if (!await store.saveSettingVerified(chatId, warningsKey, warnings)) throw new Error('Anti-badword warning counters could not be persisted.');
        }
        return true;
    }
    catch (error) {
        console.error('Error resetting warning count:', error);
        return false;
    }
}
async function handleAntiBadwordCommand(sock, chatId, message, match) {
    if (!match) {
        return sock.sendMessage(chatId, {
            text: `*ANTIBADWORD SETUP*\n\n*.antibadword on*\nTurn on antibadword\n\n*.antibadword set <action>*\nSet action: delete/kick/warn\n\n*.antibadword off*\nDisables antibadword in this group\n\nStorage: ${HAS_DB ? 'Database' : 'File System'}`
        }, { quoted: message });
    }
    if (match === 'on') {
        const existingConfig = await getAntiBadword(chatId, 'on');
        if (existingConfig?.enabled) {
            return sock.sendMessage(chatId, { text: '*AntiBadword is already enabled for this group*' });
        }
        const saved = await setAntiBadword(chatId, 'on', 'delete');
        return sock.sendMessage(chatId, { text: saved ? '*AntiBadword has been enabled. Use .antibadword set <action> to customize action*' : '❌ AntiBadword could not be saved.' }, { quoted: message });
    }
    if (match === 'off') {
        const config = await getAntiBadword(chatId, 'on');
        if (!config?.enabled) {
            return sock.sendMessage(chatId, { text: '*AntiBadword is already disabled for this group*' }, { quoted: message });
        }
        const saved = await removeAntiBadword(chatId);
        return sock.sendMessage(chatId, { text: saved ? '*AntiBadword has been disabled for this group*' : '❌ AntiBadword could not be disabled because persistence failed.' }, { quoted: message });
    }
    if (match.startsWith('set')) {
        const action = match.split(' ')[1];
        if (!action || !['delete', 'kick', 'warn'].includes(action)) {
            return sock.sendMessage(chatId, { text: '*Invalid action. Choose: delete, kick, or warn*' }, { quoted: message });
        }
        const saved = await setAntiBadword(chatId, 'on', action);
        return sock.sendMessage(chatId, { text: saved ? `*AntiBadword action set to: ${action}*` : '❌ AntiBadword action could not be saved.' }, { quoted: message });
    }
    return sock.sendMessage(chatId, { text: '*Invalid command. Use .antibadword to see usage*' }, { quoted: message });
}
async function handleBadwordDetection(sock, chatId, message, userMessage, senderId) {
    if (!chatId.endsWith('@g.us') || message.key.fromMe) return;
    const antiBadwordConfig = await loadAntibadwordConfig(chatId);
    if (!antiBadwordConfig?.enabled) return;
    const cleanMessage = userMessage.toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const badWords = [
        'gandu', 'madarchod', 'bhosdike', 'bsdk', 'fucker', 'bhosda',
        'lauda', 'laude', 'betichod', 'chutiya', 'maa ki chut', 'behenchod',
        'behen ki chut', 'tatto ke saudagar', 'machar ki jhant', 'jhant ka baal',
        'randi', 'chuchi', 'boobs', 'boobies', 'tits', 'idiot', 'nigga', 'fuck',
        'dick', 'bitch', 'bastard', 'asshole', 'asu', 'awyu', 'teri ma ki chut',
        'teri maa ki', 'lund', 'lund ke baal', 'mc', 'lodu', 'benchod',
        'shit', 'damn', 'hell', 'piss', 'crap', 'bastard', 'slut', 'whore', 'prick',
        'motherfucker', 'cock', 'cunt', 'pussy', 'twat', 'wanker', 'douchebag', 'jackass',
        'moron', 'retard', 'scumbag', 'skank', 'slutty', 'arse', 'bugger', 'sod off',
        'chut', 'laude ka baal', 'madar', 'behen ke lode', 'chodne', 'sala kutta',
        'harami', 'randi ki aulad', 'gaand mara', 'chodu', 'lund le', 'gandu saala',
        'kameena', 'haramzada', 'chamiya', 'chodne wala', 'chudai', 'chutiye ke baap',
        'fck', 'fckr', 'fcker', 'fuk', 'fukk', 'fcuk', 'btch', 'bch', 'bsdk', 'f*ck', 'assclown',
        'a**hole', 'f@ck', 'b!tch', 'd!ck', 'n!gga', 'f***er', 's***head', 'a$$', 'l0du', 'lund69',
        'spic', 'chink', 'cracker', 'towelhead', 'gook', 'kike', 'paki', 'honky',
        'wetback', 'raghead', 'jungle bunny', 'sand nigger', 'beaner',
        'blowjob', 'handjob', 'cum', 'cumshot', 'jizz', 'deepthroat', 'fap',
        'hentai', 'MILF', 'anal', 'orgasm', 'dildo', 'vibrator', 'gangbang',
        'threesome', 'porn', 'sex', 'xxx',
        'fag', 'faggot', 'dyke', 'tranny', 'homo', 'sissy', 'fairy', 'lesbo',
        'weed', 'pot', 'coke', 'heroin', 'meth', 'crack', 'dope', 'bong', 'kush',
        'hash', 'trip', 'rolling'
    ];
    const configuredWords = Array.isArray(antiBadwordConfig.words)
        ? antiBadwordConfig.words.map(word => String(word || '').toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
        : [];
    const allBadWords = [...new Set([...badWords, ...configuredWords])];
    const messageWords = cleanMessage.split(' ');
    let containsBadWord = false;
    for (const word of messageWords) {
        if (word.length < 2)
            continue;
        if (allBadWords.includes(word)) {
            containsBadWord = true;
            break;
        }
        for (const badWord of allBadWords) {
            if (badWord.includes(' ')) {
                if (cleanMessage.includes(badWord)) {
                    containsBadWord = true;
                    break;
                }
            }
        }
        if (containsBadWord)
            break;
    }
    if (!containsBadWord)
        return;
    const adminStatus = await isAdmin(sock, chatId, senderId);
    if (!adminStatus?.metadataVerified) throw new Error('Group roles could not be verified; antibadword moderation skipped.');
    const { isSenderAdmin, isBotAdmin } = adminStatus;
    if (!isBotAdmin || isSenderAdmin) return;
    try {
        await sock.sendMessage(chatId, {
            delete: message.key
        });
    }
    catch (err) {
        console.error('Error deleting message:', err);
        return;
    }
    switch (antiBadwordConfig.action || 'delete') {
        case 'delete':
            await sock.sendMessage(chatId, {
                text: `*@${senderId.split('@')[0]} bad words are not allowed here*`,
                mentions: [senderId]
            });
            break;
        case 'kick':
            try {
                await sock.groupParticipantsUpdate(chatId, [senderId], 'remove');
                await sock.sendMessage(chatId, {
                    text: `*@${senderId.split('@')[0]} has been kicked for using bad words*`,
                    mentions: [senderId]
                });
            }
            catch (error) {
                console.error('Error kicking user:', error);
            }
            break;
        case 'warn': {
            const warningCount = await incrementWarningCount(chatId, senderId);
            if (warningCount >= 3) {
                try {
                    await sock.groupParticipantsUpdate(chatId, [senderId], 'remove');
                    await resetWarningCount(chatId, senderId);
                    await sock.sendMessage(chatId, {
                        text: `*@${senderId.split('@')[0]} has been kicked after 3 warnings*`,
                        mentions: [senderId]
                    });
                }
                catch (error) {
                    console.error('Error kicking user after warnings:', error);
                }
            }
            else {
                await sock.sendMessage(chatId, {
                    text: `*@${senderId.split('@')[0]} warning ${warningCount}/3 for using bad words*`,
                    mentions: [senderId]
                });
            }
            break;
        }
    }
    return true;
}
export { handleAntiBadwordCommand, handleBadwordDetection, setAntiBadword, getAntiBadword, removeAntiBadword, incrementWarningCount, resetWarningCount };
