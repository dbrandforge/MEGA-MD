const pendingLeaves = new Map();
const CONFIRMATION_WINDOW_MS = 60_000;

export default {
    command: 'gcleave',
    aliases: ['leavegroup', 'groupleave', 'leavegc'],
    category: 'owner',
    description: 'Root-creator-only, two-step group departure',
    usage: '.gcleave [group-jid] then .gcleave confirm [group-jid]',
    rootOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const channelInfo = context.channelInfo || {};
        if (!context.senderIsRootCreator) {
            return sock.sendMessage(chatId, {
                text: '😂 Nice attempt. Group exits are a root-creator privilege, not a command anyone can borrow.',
                ...channelInfo
            }, { quoted: message });
        }

        const isConfirm = String(args[0] || '').toLowerCase() === 'confirm';
        const targetArg = isConfirm ? args[1] : args[0];
        const targetJid = targetArg?.includes('@g.us') ? targetArg : chatId;
        if (!targetJid.endsWith('@g.us')) {
            return sock.sendMessage(chatId, {
                text: '❌ This command only works for a group. Use .gcleave to request departure, then .gcleave confirm.',
                ...channelInfo
            }, { quoted: message });
        }

        if (!isConfirm) {
            pendingLeaves.set(targetJid, { requestedAt: Date.now(), requestedBy: context.senderId || message.key.participant || '' });
            return sock.sendMessage(chatId, {
                text: `⚠️ *Confirmation required*\n\nForge Guard is being asked to leave this group: \`${targetJid}\`\n\nA root creator must separately confirm within 60 seconds using:\n*.gcleave confirm*`,
                ...channelInfo
            }, { quoted: message });
        }

        const pending = pendingLeaves.get(targetJid);
        if (!pending || Date.now() - pending.requestedAt > CONFIRMATION_WINDOW_MS) {
            pendingLeaves.delete(targetJid);
            return sock.sendMessage(chatId, {
                text: '⌛ No active leave request exists for this group. Nothing has been changed. Start again with .gcleave.',
                ...channelInfo
            }, { quoted: message });
        }

        pendingLeaves.delete(targetJid);
        try {
            await sock.sendMessage(targetJid, {
                text: '👋 *Forge Guard is leaving this group.*\n\n_Goodbye everyone!_',
                ...channelInfo
            });
            await new Promise(resolve => setTimeout(resolve, 500));
            await sock.groupLeave(targetJid);
            if (targetJid !== chatId) {
                await sock.sendMessage(chatId, {
                    text: `✅ Confirmed and left group: \`${targetJid}\``,
                    ...channelInfo
                }, { quoted: message });
            }
        } catch (error) {
            console.error('[GROUPLEAVE] Error:', error.message);
            await sock.sendMessage(chatId, {
                text: `❌ Failed to leave group: ${error.message}`,
                ...channelInfo
            }, { quoted: message });
        }
    }
};
