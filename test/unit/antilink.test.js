import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
    saveSettingVerified: vi.fn(async () => true),
    getSettingResult: vi.fn(async () => ({ ok: true, found: true, value: { enabled: true, action: 'delete' } })),
    isOwnerOrSudo: vi.fn(async () => false),
    isAdmin: vi.fn(async () => ({ metadataVerified: true, isSenderAdmin: false }))
}));

vi.mock('../../lib/lightweight_store.js', () => ({
    default: { saveSettingVerified: mocks.saveSettingVerified, getSettingResult: mocks.getSettingResult }
}));
vi.mock('../../lib/isOwner.js', () => ({ default: mocks.isOwnerOrSudo }));
vi.mock('../../lib/isAdmin.js', () => ({ default: mocks.isAdmin }));

import antilink, { handleLinkDetection } from '../../plugins/antilink.js';
import { detectLinkType } from '../../lib/linkDetection.js';

const GROUP = '120363000000000001@g.us';

describe('antilink persistence feedback', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('does not accept an antilink enable when persistence verification fails', async () => {
        mocks.saveSettingVerified.mockResolvedValueOnce(false);
        await expect(antilink.setAntilink(GROUP, 'on', 'delete')).resolves.toBe(false);
        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(
            GROUP,
            'antilink',
            { enabled: true, action: 'delete', type: 'on' }
        );
    });

    it('accepts an antilink configuration only after persistence verification succeeds', async () => {
        await expect(antilink.setAntilink(GROUP, 'on', 'warn')).resolves.toBe(true);
        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(
            GROUP,
            'antilink',
            { enabled: true, action: 'warn', type: 'on' }
        );
    });

    it('does not claim antilink was disabled when persistence verification fails', async () => {
        mocks.saveSettingVerified.mockResolvedValueOnce(false);
        const sent = [];
        const sock = {
            sendMessage: vi.fn(async (jid, content) => {
                sent.push({ jid, content });
                return {};
            })
        };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await antilink.handler(sock, message, ['off'], {
            chatId: GROUP,
            channelInfo: {}
        });

        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(
            GROUP,
            'antilink',
            { enabled: false, action: null, type: null }
        );
        expect(sent.at(-1).content.text).toContain('Could not disable antilink');
    });

    it('confirms antilink is disabled only after persistence verification succeeds', async () => {
        const sent = [];
        const sock = {
            sendMessage: vi.fn(async (jid, content) => {
                sent.push({ jid, content });
                return {};
            })
        };
        const message = { key: { remoteJid: GROUP }, message: {} };

        await antilink.handler(sock, message, ['off'], {
            chatId: GROUP,
            channelInfo: {}
        });

        expect(mocks.saveSettingVerified).toHaveBeenCalledWith(
            GROUP,
            'antilink',
            { enabled: false, action: null, type: null }
        );
        expect(sent.at(-1).content.text).toContain('Antilink disabled');
    });

    it('does not delete ordinary prose matching the production false-positive report', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: {
                id: 'false-positive-regression',
                remoteJid: GROUP,
                participant: '2348012345678@s.whatsapp.net'
            },
            message: { conversation: "Omoh bot fast past Render ooo Render hasn't finished printing the message before the bot deleted it..." }
        };

        const result = await handleLinkDetection(
            sock,
            GROUP,
            message,
            "omoh bot fast past render ooo render hasn't finished printing the message before the bot deleted it...",
            '2348012345678@s.whatsapp.net'
        );

        expect(result).toBeUndefined();
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

    it('does not delete the recovered sneaky-link conversational phrase', async () => {
        const sock = { sendMessage: vi.fn(async () => ({})) };
        const message = {
            key: {
                id: 'sneaky-link-regression',
                remoteJid: GROUP,
                participant: '2348012345678@s.whatsapp.net'
            },
            message: { conversation: 'I get sneaky link wey dey remit on a normal like better fundz oh. All.of us dey same WhatsApp gc.' }
        };

        const result = await handleLinkDetection(
            sock,
            GROUP,
            message,
            message.message.conversation.toLowerCase(),
            '2348012345678@s.whatsapp.net'
        );

        expect(result).toBeUndefined();
        expect(sock.sendMessage).not.toHaveBeenCalled();
    });

});


describe('public-suffix-aware anti-link detection', () => {
    it.each([
        ['ordinary word', 'link', null],
        ['relationship phrase', 'I have a sneaky link wey dey remit', null],
        ['recovered message false positive', 'Ok the guy on the ss wants relationship and me no dey do relationship. And I get sneaky link wey dey remit on a normal like better fundz oh. All.of us dey same WhatsApp gc.', null],
        ['production Render status phrase', "Omoh bot fast past Render ooo Render hasn't finished printing the message before the bot deleted it...", null],
        ['dotted phrase with invalid suffix', 'friend.enemy', null],
        ['short bare dotted prose', 'ui.mc', null],
        ['short bare host with explicit scheme', 'https://ui.mc', 'Link'],
        ['short bare host with www marker', 'www.ui.mc', 'Link'],
        ['short bare host with a path', 'ui.mc/profile', 'Link'],
        ['spoken dot phrase', 'friend dot enemy', null],
        ['email address', 'Contact me at person@gmail.com', null],
        ['bare public domain', 'Visit example.com for details', 'Link'],
        ['Nigerian domain', 'Visit example.com.ng for details', 'Link'],
        ['UK multi-label domain', 'Visit example.co.uk for details', 'Link'],
        ['www URL', 'Visit www.example.com/page', 'Link'],
        ['explicit HTTPS URL', 'Visit https://example.com/path?q=1', 'Link'],
        ['WhatsApp group invite', 'Join https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv', 'WhatsApp Group'],
        ['WhatsApp channel invite', 'Follow https://whatsapp.com/channel/0029AbCdEfGhIjKlMnOp', 'WhatsApp Channel'],
        ['Telegram invite', 'Join https://t.me/example_group', 'Telegram']
    ])('classifies %s', (_label, message, expected) => {
        expect(detectLinkType(message)).toBe(expected);
    });
});
