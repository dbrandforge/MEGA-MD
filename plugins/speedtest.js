import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);
export default {
    command: 'speedtest',
    aliases: ['speed', 'netspeed'],
    category: 'utility',
    description: 'Test internet speed of the server',
    usage: '.speedtest',
    ownerOnly: true,
    async handler(sock, message, args, context) {
        const { chatId, channelInfo } = context;
        await sock.sendMessage(chatId, {
            text: '🔄 *Testing internet speed...*\n\nPlease wait, this may take a moment.',
            ...channelInfo
        }, { quoted: message });

        // Keep a slow diagnostic task outside the per-chat inbound message queue.
        void (async () => {
            try {
                const { stdout, stderr } = await execAsync('python3 lib/speed.py', { timeout: 120000 });
                const result = (stdout || stderr || '').trim();
                await sock.sendMessage(chatId, {
                    text: result || '❌ No output from speed test.',
                    ...channelInfo
                }, { quoted: message });
            } catch (error) {
                await sock.sendMessage(chatId, {
                    text: `❌ Speed test failed: ${String(error?.message || error).slice(0, 300)}`,
                    ...channelInfo
                }, { quoted: message }).catch(() => {});
            }
        })();
    }
};