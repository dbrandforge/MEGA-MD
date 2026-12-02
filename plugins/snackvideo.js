export default {
    command: 'snack',
    aliases: ['snackvideo', 'snackdl'],
    category: 'downloader',
    description: 'SnackVideo downloads are unavailable until a supported provider is verified',
    usage: '.snack <SnackVideo URL>',
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        await sock.sendMessage(chatId, {
            text: 'SnackVideo is not currently supported by the verified Forge Guard media provider. I will not route your link through an unverified downloader API.'
        }, { quoted: message });
    },
};
