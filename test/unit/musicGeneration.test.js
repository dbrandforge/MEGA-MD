import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { axiosMock } = vi.hoisted(() => ({
    axiosMock: { post: vi.fn(), get: vi.fn() }
}));
vi.mock('axios', () => ({ default: axiosMock }));

import { generateMusicTrack } from '../../lib/musicGeneration.js';

describe('Free.ai music submission accounting', () => {
    beforeEach(() => {
        axiosMock.post.mockReset();
        axiosMock.get.mockReset();
    });

    afterEach(() => vi.unstubAllEnvs());

    it('marks provider-submitted failures so the daily allowance is not refunded', async () => {
        vi.stubEnv('FREE_AI_API_KEY', 'test-free-ai-key');
        axiosMock.post.mockRejectedValue(new Error('provider unavailable'));
        await expect(generateMusicTrack({
            prompt: 'Original song',
            lyrics: 'Original lyrics for a test song'
        })).rejects.toMatchObject({
            message: 'provider unavailable',
            providerRequestStarted: true
        });
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
    });

    it('leaves preflight failures eligible for quota refund without calling the provider', async () => {
        vi.stubEnv('FREE_AI_API_KEY', '');
        await expect(generateMusicTrack({
            prompt: 'Original song',
            lyrics: 'Original lyrics for a test song'
        })).rejects.toMatchObject({ message: 'FREE_AI_API_KEY is not configured.' });
        expect(axiosMock.post).not.toHaveBeenCalled();
    });
});
