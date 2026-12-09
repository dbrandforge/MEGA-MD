import { describe, expect, it, vi } from 'vitest';
import { createWaWebVersionResolver } from '../../lib/waWebVersion.js';

describe('WhatsApp Web version resolver', () => {
    it('uses the live revision and supplies browser headers', async () => {
        const fetchVersion = vi.fn(async () => ({ version: [2, 3000, 1234567890], isLatest: true }));
        const log = vi.fn();
        const resolve = createWaWebVersionResolver({ fetchVersion, log });

        await expect(resolve()).resolves.toEqual([2, 3000, 1234567890]);
        expect(fetchVersion).toHaveBeenCalledTimes(1);
        expect(fetchVersion.mock.calls[0][0].headers['sec-fetch-dest']).toBe('document');
        expect(log).toHaveBeenCalledWith('info', expect.stringContaining('live WhatsApp Web revision'));
    });

    it('attempts the bundled revision after a live lookup is rate-limited', async () => {
        const fetchVersion = vi.fn(async () => ({
            version: [2, 3000, 987654321],
            isLatest: false,
            error: { message: 'Failed to fetch sw.js: Too Many Requests' }
        }));
        const log = vi.fn();
        const resolve = createWaWebVersionResolver({ fetchVersion, log });

        await expect(resolve()).resolves.toEqual([2, 3000, 987654321]);
        expect(log).toHaveBeenCalledWith('warning', expect.stringContaining('bundled fallback revision'));
    });

    it('does not repeat the live lookup during the cooldown', async () => {
        let time = 1000;
        const fetchVersion = vi.fn(async () => ({ version: [2, 3000, 123], isLatest: true }));
        const resolve = createWaWebVersionResolver({ fetchVersion, now: () => time, cooldownMs: 60000 });

        await resolve();
        time += 30000;
        await resolve();
        expect(fetchVersion).toHaveBeenCalledTimes(1);
        time += 30001;
        await resolve();
        expect(fetchVersion).toHaveBeenCalledTimes(2);
    });

    it('reuses a cached revision if the fetch helper throws', async () => {
        let shouldThrow = false;
        const fetchVersion = vi.fn(async () => {
            if (shouldThrow) throw new Error('network unavailable');
            return { version: [2, 3000, 456], isLatest: true };
        });
        const resolve = createWaWebVersionResolver({ fetchVersion });
        await resolve();
        shouldThrow = true;
        await expect(resolve()).resolves.toEqual([2, 3000, 456]);
    });

    it('rejects malformed revisions instead of passing them to the socket', async () => {
        const resolve = createWaWebVersionResolver({
            fetchVersion: async () => ({ version: [2, '3000'], isLatest: false })
        });
        await expect(resolve()).rejects.toThrow('no valid revision');
    });
});
