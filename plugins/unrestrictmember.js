import { removeRestrictedMember } from '../lib/restrictedMembers.js';
import { getRoleCommandTargets } from '../lib/roleCommandTargets.js';
import { isCreatorAccount } from '../lib/creatorRegistry.js';
import { getCachedGroupMetadata } from '../lib/isOwner.js';

export default {
    command: 'unrestrictmember',
    aliases: ['memberunrestrict'],
    category: 'admin',
    description: 'Restore normal bot access to a restricted member.',
    usage: '.unrestrictmember @user',
    groupOnly: true,
    adminOnly: true,
    async handler(sock, message, args, context) {
        const chatId = context.chatId || message.key.remoteJid;
        const targets = await getRoleCommandTargets(sock, chatId, message);
        if (!targets.length) return sock.sendMessage(chatId, { text: 'Mention or reply to the restricted member you want to restore.' }, { quoted: message });
        if (context.isRestrictedCreator || context.isRestrictedAdmin) {
            if (targets.some(isCreatorAccount)) return sock.sendMessage(chatId, { text: 'Restricted roles cannot change Creator accounts.' }, { quoted: message });
            const metadata = await getCachedGroupMetadata(sock, chatId);
            const adminTargets = targets.filter(target => (metadata.participants || []).some(participant =>
                [participant.id, participant.lid, participant.phoneNumber].includes(target) && participant.admin
            ));
            if (adminTargets.length) return sock.sendMessage(chatId, { text: 'Restricted roles cannot change Admin or Restricted Admin roles.' }, { quoted: message });
        }
        const removed = await removeRestrictedMember(chatId, targets);
        return sock.sendMessage(chatId, { text: removed ? '✅ Normal bot access restored for that member.' : 'No restricted-member role was found for that account.' }, { quoted: message });
    }
};
