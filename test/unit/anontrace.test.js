import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    isOwnerOnly: vi.fn(),
    getCachedGroupMetadata: vi.fn(),
    getAnonymousSubmissionRecord: vi.fn(),
    findAnonymousSubmissionRecordsByText: vi.fn(),
    findAnonymousSubmissionRecordsByImageFingerprint: vi.fn(),
    recordAnonymousAuditLookup: vi.fn()
}));

vi.mock('../../config.js', () => ({
    default: { creatorNumber: '2349034451454', ownerNumber: '2349034451454' }
}));
vi.mock('../../lib/creatorRegistry.js', () => ({ isRootCreator: (value) => String(value || '').includes('2349034451454') }));
vi.mock('../../lib/isOwner.js', () => ({
    isOwnerOnly: mocks.isOwnerOnly,
    getCachedGroupMetadata: mocks.getCachedGroupMetadata
}));
vi.mock('@whiskeysockets/baileys', () => ({ downloadMediaMessage: vi.fn() }));
vi.mock('../../lib/anonImage.js', () => ({ getAnonymousImageFingerprint: vi.fn() }));
vi.mock('../../lib/anonymousAudit.js', () => ({
    getAnonymousSubmissionRecord: mocks.getAnonymousSubmissionRecord,
    findAnonymousSubmissionRecordsByText: mocks.findAnonymousSubmissionRecordsByText,
    findAnonymousSubmissionRecordsByImageFingerprint: mocks.findAnonymousSubmissionRecordsByImageFingerprint,
    recordAnonymousAuditLookup: mocks.recordAnonymousAuditLookup
}));

import anontrace from '../../plugins/anontrace.js';
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { getAnonymousImageFingerprint } from '../../lib/anonImage.js';

const creatorJid = '2349034451454@s.whatsapp.net';
const groupJid = '120363412352644891@g.us';

function makeMessage(overrides = {}) {
    return {
        key: { remoteJid: groupJid, participant: creatorJid },
        message: { conversation: '.anontrace msg-123' },
        ...overrides
    };
}

describe('creator-only anonymous forensic lookup', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.isOwnerOnly.mockReturnValue(true);
        mocks.findAnonymousSubmissionRecordsByText.mockResolvedValue([]);
        mocks.findAnonymousSubmissionRecordsByImageFingerprint.mockResolvedValue([]);
        mocks.getAnonymousSubmissionRecord.mockResolvedValue({
            submissionId: 'sub-123',
            groupId: groupJid,
            submittedAt: new Date('2026-11-23T10:00:00Z'),
            deliveredAt: new Date('2026-11-23T10:00:02Z'),
            status: 'sent',
            whatsappMessageId: 'msg-123',
            ipAddress: '203.0.113.10',
            userAgent: 'ExampleBrowser/1.0',
            ipCorrelationHash: 'ip-hash',
            contentIntegrityHash: 'content-hash',
            client: {
                browser: 'Chrome',
                browserVersion: '120',
                os: 'Android',
                osVersion: '14',
                deviceType: 'mobile',
                deviceModel: 'Pixel 8',
                language: 'en-NG',
                clientHints: {}
            }
        });
        mocks.recordAnonymousAuditLookup.mockResolvedValue(true);
    });

    it('sends the complete forensic report to creator DM only when invoked in a group', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}) };
        await anontrace.handler(sock, makeMessage(), ['msg-123'], {
            chatId: groupJid,
            senderId: creatorJid
        });

        expect(mocks.getAnonymousSubmissionRecord).toHaveBeenCalledWith('msg-123');
        expect(mocks.recordAnonymousAuditLookup).toHaveBeenCalledWith({
            actorId: creatorJid,
            reference: 'msg-123',
            found: true
        });
        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Public IP: 203.0.113.10');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Device model: Pixel 8');
        expect(sock.sendMessage.mock.calls[0][0]).not.toBe(groupJid);
    });

    it('sends not-found and usage responses to creator DM, never the group', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}) };
        mocks.getAnonymousSubmissionRecord.mockResolvedValueOnce(null);
        await anontrace.handler(sock, makeMessage(), ['old-message-id'], {
            chatId: groupJid,
            senderId: creatorJid
        });
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('No forensic record was found');

        sock.sendMessage.mockClear();
        await anontrace.handler(sock, makeMessage(), [], {
            chatId: groupJid,
            senderId: creatorJid
        });
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Usage: .anontrace');
    });

    it('does not disclose any forensic record to a non-creator', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}) };
        
        await anontrace.handler(sock, makeMessage({
            key: { remoteJid: groupJid, participant: '2348000000000@s.whatsapp.net' }
        }), ['msg-123'], {
            chatId: groupJid,
            senderId: '2348000000000@s.whatsapp.net'
        });

        expect(mocks.getAnonymousSubmissionRecord).not.toHaveBeenCalled();
        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(sock.sendMessage.mock.calls[0][0]).toBe(groupJid);
        expect(sock.sendMessage.mock.calls[0][1].text).not.toContain('203.0.113.10');
    });
    it('finds a submission from a re-uploaded image without requiring text arguments', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}), updateMediaMessage: vi.fn() };
        const imageRecord = {
            submissionId: 'sub-image-1',
            groupId: groupJid,
            submittedAt: new Date('2026-12-12T23:42:00Z'),
            status: 'sent',
            ipAddress: '203.0.113.12',
            client: { browser: 'Chrome', os: 'Android', deviceType: 'mobile', deviceModel: 'SM-A217F' }
        };
        vi.mocked(downloadMediaMessage).mockResolvedValueOnce(Buffer.from('image-bytes'));
        vi.mocked(getAnonymousImageFingerprint).mockResolvedValueOnce('0123456789abcdef');
        mocks.findAnonymousSubmissionRecordsByImageFingerprint.mockResolvedValueOnce([imageRecord]);
        await anontrace.handler(sock, makeMessage({ message: { imageMessage: { mimetype: 'image/jpeg' } } }), [], {
            chatId: groupJid, senderId: creatorJid
        });
        expect(downloadMediaMessage).toHaveBeenCalledTimes(1);
        expect(mocks.findAnonymousSubmissionRecordsByImageFingerprint).toHaveBeenCalledWith('0123456789abcdef', 6);
        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Public IP: 203.0.113.12');
    });

    it('finds a single submission by exact extracted text and privately returns its forensic report', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}) };
        mocks.getAnonymousSubmissionRecord.mockResolvedValueOnce(null);
        mocks.findAnonymousSubmissionRecordsByText.mockResolvedValueOnce([{
            submissionId: 'sub-text-1',
            groupId: groupJid,
            submittedAt: new Date('2026-12-12T23:42:00Z'),
            status: 'sent',
            whatsappMessageId: 'msg-text-1',
            ipAddress: '203.0.113.11',
            userAgent: 'ExampleBrowser/2.0',
            client: { browser: 'Chrome', os: 'Android', deviceType: 'mobile', deviceModel: 'SM-A217F' }
        }]);
        await anontrace.handler(sock, makeMessage(), ['I wish to see labake nude one day'], {
            chatId: groupJid, senderId: creatorJid
        });
        expect(mocks.findAnonymousSubmissionRecordsByText).toHaveBeenCalledWith('I wish to see labake nude one day', 6);
        expect(sock.sendMessage).toHaveBeenCalledTimes(1);
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Public IP: 203.0.113.11');
    });

    it('asks the creator to disambiguate multiple exact-text matches without disclosing forensic fields', async () => {
        const sock = { sendMessage: vi.fn().mockResolvedValue({}) };
        mocks.getAnonymousSubmissionRecord.mockResolvedValueOnce(null);
        mocks.findAnonymousSubmissionRecordsByText.mockResolvedValueOnce([
            { submissionId: 'sub-a', groupId: groupJid, submittedAt: new Date('2026-12-12T10:00:00Z') },
            { submissionId: 'sub-b', groupId: groupJid, submittedAt: new Date('2026-12-11T10:00:00Z') }
        ]);
        await anontrace.handler(sock, makeMessage(), ['same anonymous text'], {
            chatId: groupJid, senderId: creatorJid
        });
        expect(sock.sendMessage.mock.calls[0][0]).toBe(creatorJid);
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('Multiple anonymous submissions match');
        expect(sock.sendMessage.mock.calls[0][1].text).toContain('sub-a');
        expect(sock.sendMessage.mock.calls[0][1].text).not.toContain('Public IP:');
    });

});
