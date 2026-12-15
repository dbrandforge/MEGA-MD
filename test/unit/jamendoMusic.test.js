import { describe, expect, it } from 'vitest';
import { normalizeJamendoTrack } from '../../lib/jamendoMusic.js';
import { normalizeAudiusTrack } from '../../lib/audiusMusic.js';

describe('Jamendo catalogue filtering', () => {
    const base = { id: 7, name: 'Song', artist_name: 'Art', duration: 120, audiodownload_allowed: true, audiodownload: 'https://prod-1.storage.jamendo.com/download/track/7/mp32/' };
    it('keeps downloadable tracks', () => {
        expect(normalizeJamendoTrack(base)).toMatchObject({ source: 'jamendo', id: '7', title: 'Song' });
    });
    it('drops tracks where download is not allowed or url is missing', () => {
        expect(normalizeJamendoTrack({ ...base, audiodownload_allowed: false })).toBeNull();
        expect(normalizeJamendoTrack({ ...base, audiodownload: '' })).toBeNull();
    });
});

describe('Audius gated downloads', () => {
    it('drops tracks flagged downloadable but with access.download=false', () => {
        expect(normalizeAudiusTrack({ id: 'a', title: 'x', duration: 90, is_downloadable: true, access: { stream: true, download: false }, user: { name: 'u' } })).toBeNull();
        expect(normalizeAudiusTrack({ id: 'a', title: 'x', duration: 90, is_downloadable: true, access: { download: true }, user: { name: 'u' } })).toMatchObject({ source: 'audius' });
    });
});
