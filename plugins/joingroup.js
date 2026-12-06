function extractInviteCode(input) {
    const value = String(input || '').trim();
    const urlMatch = value.match(/(?:https?:\/\/)?chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/i);
    const candidate = urlMatch ? urlMatch[1] : value.replace(/[.,!?;]+$/g, '');
    return /^[A-Za-z0-9_-]{10,}$/.test(candidate) ? candidate : null;
}

export default {
    command: 'joingroup',
    aliases: ['join', 'gcjoin', 'groupinfo'],
    category: 'owner',
    description: 'Join a group via invite link or get group info from link',
    usage: '.joingroup <link or code>\n.groupinfo <link or code>',
    ownerOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const channelInfo = context.channelInfo || {};
        const rawText = (context.rawText || '').toLowerCase();
        const isInfo = rawText.startsWith('.groupinfo');
        const input = args.join(' ').trim();
        const code = extractInviteCode(input);
        if (!code) {
            return sock.sendMessage(chatId, {
                text: `*${isInfo ? '🔍 GROUP INFO' : '🚪 JOIN GROUP'}*\n\nProvide a valid WhatsApp invite URL or invite code.\nExample: .join https://chat.whatsapp.com/INVITECODE`,
                ...channelInfo
            }, { quoted: message });
        }
        try {
            if (isInfo) {
                const info = await sock.groupGetInviteInfo(code);
                const members = info.participants?.length || 0;
                return sock.sendMessage(chatId, {
                    text: `🔍 *GROUP INFO*\n\n*Name:* ${info.subject || 'Unknown'}\n*Description:* ${info.desc || 'None'}\n*Members:* ${members}\n*Created:* ${info.creation ? new Date(info.creation * 1000).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }) : 'Unknown'}\n*JID:* \`${info.id}\``,
                    ...channelInfo
                }, { quoted: message });
            }
            const response = await sock.groupAcceptInvite(code);
            return sock.sendMessage(chatId, {
                text: `✅ *Joined group successfully!*\n\nJID: \`${response}\``,
                ...channelInfo
            }, { quoted: message });
        } catch (error) {
            console.error('[JOINGROUP] Error:', error.message);
            return sock.sendMessage(chatId, {
                text: `❌ Failed to process invite: ${error.message}`,
                ...channelInfo
            }, { quoted: message });
        }
    }
};
