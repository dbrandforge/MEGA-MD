import { describe, expect, it } from 'vitest';
import { normalizeAudiusTrack } from '../../lib/audiusMusic.js';
import { classifyMediaUrl } from '../../lib/cobaltMedia.js';

describe('Audius music catalogue filtering', () => {
    it('accepts only downloadable tracks with valid duration and identity', () => {
        const track = normalizeAudiusTrack({
            id: 'track-1',
            title: 'Test Track',
            duration: 182,
            is_downloadable: true,
            user: { name: 'Test Artist' },
        });
        expect(track).toMatchObject({
            id: 'track-1',
            title: 'Test Track',
            artist: 'Test Artist',
            duration: 182,
        });
    });

    it('strips control characters without dropping ordinary letters', () => {
        const track = normalizeAudiusTrack({ id: 'clean-track', title: 'Test\u0000 Track', duration: 90, is_downloadable: true, user: { name: 'Test Artist' } });
        expect(track.title).toBe('Test Track');
    });

    it('normalizes repeated whitespace in track metadata', () => {
        const track = normalizeAudiusTrack({ id: 'space-track', title: '  Track   Name  ', duration: 90, is_downloadable: true, user: { name: '  Artist   Name ' } });
        expect(track.title).toBe('Track Name');
        expect(track.artist).toBe('Artist Name');
    });

    it('rejects tracks not marked downloadable', () => {
        expect(normalizeAudiusTrack({
            id: 'track-2',
            title: 'Not Downloadable',
            duration: 180,
            is_downloadable: false,
        })).toBeNull();
    });

    it('normalizes artist handles when a display name is absent', () => {
        const track = normalizeAudiusTrack({ id: 'track-handle', title: 'Handle Track', duration: 90, is_downloadable: true, user: { handle: 'artist_handle' } });
        expect(track.artist).toBe('artist_handle');
    });

    it('rejects incomplete track records', () => {
        expect(normalizeAudiusTrack({ title: 'Missing identity', duration: 120, is_downloadable: true })).toBeNull();
    });

    it('rejects tracks outside the duration cap', () => {
        expect(normalizeAudiusTrack({
            id: 'track-3',
            title: 'Long Track',
            duration: 13 * 60,
            is_downloadable: true,
        })).toBeNull();
    });
});

describe('social media URL classification', () => {
    it('recognizes supported public platforms', () => {
        expect(classifyMediaUrl('https://www.instagram.com/reel/example/')).toBe('instagram.com');
        expect(classifyMediaUrl('https://www.tiktok.com/@artist/video/123')).toBe('tiktok.com');
        expect(classifyMediaUrl('https://x.com/artist/status/123')).toBe('x.com');
        expect(classifyMediaUrl('https://www.reddit.com/r/example/comments/123')).toBe('reddit.com');
    });

    it('identifies YouTube separately so download policy can block it', () => {
        expect(classifyMediaUrl('https://youtu.be/abcdefghijk')).toBe('youtube');
    });

    it('rejects non-HTTPS and unsupported domains', () => {
        expect(() => classifyMediaUrl('http://www.instagram.com/reel/example/')).toThrow();
        expect(() => classifyMediaUrl('https://example.com/video')).toThrow();
        expect(() => classifyMediaUrl('https://127.0.0.1/private')).toThrow();
        expect(() => classifyMediaUrl('https://[::ffff:7f00:1]/private')).toThrow();
        expect(() => classifyMediaUrl('https://user:pass@www.instagram.com/reel/example/')).toThrow();
        expect(() => classifyMediaUrl('https://www.instagram.com:8443/reel/example/')).toThrow();
    });
});
