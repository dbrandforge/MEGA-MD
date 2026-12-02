import { describe, expect, it } from 'vitest';
import { getMediaQuotaWindows, normalizeMediaQuotaJid, reserveMediaDownloadQuota, validateMediaQuotaLimit } from '../../lib/mediaQuota.js';
import { getMediaJobState, withMediaJobLock } from '../../lib/mediaJobGate.js';
import mediaQuotaPlugin from '../../plugins/mediaquota.js';

describe('media quota administration command', () => {
    it('is registered as a strict owner-only command', () => {
        expect(mediaQuotaPlugin).toMatchObject({ command: 'mediaquota', category: 'downloader', strictOwnerOnly: true });
    });
});

describe('media download quota limit validation', () => {
    it('accepts only whole-number overrides from zero through one thousand', () => {
        expect(validateMediaQuotaLimit('0')).toBe(0);
        expect(validateMediaQuotaLimit('5')).toBe(5);
        expect(validateMediaQuotaLimit('1000')).toBe(1000);
        for (const value of ['', ' ', '-1', '1.5', '1e2', '1001', 'abc']) {
            expect(() => validateMediaQuotaLimit(value)).toThrow();
        }
    });
});

describe('media download quota identity and windows', () => {
    it('normalizes device-qualified WhatsApp JIDs without using display names', () => {
        expect(normalizeMediaQuotaJid('2349034451454:12@s.whatsapp.net')).toBe('2349034451454@s.whatsapp.net');
        expect(normalizeMediaQuotaJid('987654321@lid')).toBe('987654321@lid');
        expect(normalizeMediaQuotaJid('Forge')).toBe('');
    });

    it('uses the West Africa calendar day even when UTC has not crossed midnight', () => {
        expect(getMediaQuotaWindows(new Date('2026-12-01T23:30:00.000Z'))).toEqual({
            dailyWindow: '2026-12-02',
            weeklyWindow: '2026-11-30',
        });
    });

    it('lets both root creators bypass persistent quotas without a database reservation', async () => {
        await expect(reserveMediaDownloadQuota('2349034451454@s.whatsapp.net', { rootCreator: true }))
            .resolves.toMatchObject({ allowed: true, bypassed: true });
        await expect(reserveMediaDownloadQuota('2348124542393@s.whatsapp.net', { rootCreator: true }))
            .resolves.toMatchObject({ allowed: true, bypassed: true });
    });

    it('starts the weekly allowance on Monday at midnight West Africa Time', () => {
        expect(getMediaQuotaWindows(new Date('2026-11-29T22:59:00.000Z')).weeklyWindow).toBe('2026-11-23');
        expect(getMediaQuotaWindows(new Date('2026-11-29T23:00:00.000Z')).weeklyWindow).toBe('2026-11-30');
    });
});

describe('shared media job gate', () => {
    it('allows only one active transfer across music and social providers', async () => {
        let finish;
        const firstJob = withMediaJobLock('2348000000000:12@s.whatsapp.net', () => new Promise(resolve => {
            finish = resolve;
        }));
        await Promise.resolve();

        expect(getMediaJobState()).toEqual({ active: true, activeUsers: 1 });
        await expect(withMediaJobLock('2348000000000@s.whatsapp.net', async () => {}))
            .rejects.toThrow('already have a download processing');
        await expect(withMediaJobLock('2348111111111@s.whatsapp.net', async () => {}))
            .rejects.toThrow('Another media job is already processing');

        finish('complete');
        await expect(firstJob).resolves.toBe('complete');
        expect(getMediaJobState()).toEqual({ active: false, activeUsers: 0 });
    });
});
