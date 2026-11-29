export default {
    command: 'echo',
    aliases: [],
    category: 'general',
    description: 'Repeats your message a specified number of times.',
    usage: '.echo <text> <count>',
    isPrefixless: true,
    async handler(sock, message, args, context) {
        const chatId = message.key.remoteJid;
        if (args.length < 2) {
            return await sock.sendMessage(chatId, { text: 'Usage: .echo <text> <count>' }, { quoted: message });
        }
        const count = parseInt(args[args.length - 1], 10);
        if (isNaN(count) || count <= 0) {
            return await sock.sendMessage(chatId, { text: 'Count must be a positive number.' }, { quoted: message });
        }
        args.pop();
        const text = args.join(' ').trim();
        const quotaRole = context?.quotaRole || 'member';
        const restrictedRole = ['member', 'restrictedAdmin', 'restrictedCreator'].includes(quotaRole);
        if (restrictedRole && count > 5) {
            return await sock.sendMessage(chatId, { text: 'Non-admin accounts can repeat a message up to 5 times per command.' }, { quoted: message });
        }
        const repeated = Array(count).fill(text).join('\n');
        await sock.sendMessage(chatId, { text: repeated }, { quoted: message });
    }
};
