import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { axiosMock } = vi.hoisted(() => ({ axiosMock: { post: vi.fn(), get: vi.fn() } }));
vi.mock('axios', () => ({ default: axiosMock }));

import { generateMusicTrack } from '../../lib/musicGeneration.js';

function makeWav() {
    const buffer = Buffer.alloc(256);
    buffer.write('RIFF', 0, 'ascii');
    buffer.write('WAVE', 8, 'ascii');
    return buffer;
}

const spaceInfo = {
    named_endpoints: {
        '/generate_music': {
            parameters: [
                { parameter_name: 'captions', parameter_default: '' },
                { parameter_name: 'lyrics', parameter_default: '' },
                { parameter_name: 'vocal_language', parameter_default: 'en' },
                { parameter_name: 'audio_duration', parameter_default: 30 }
            ],
            returns: [{ component: 'audio' }]
        }
    }
};

describe('Hugging Face primary music provider with FreeAI fallback', () => {
    beforeEach(() => {
        axiosMock.post.mockReset();
        axiosMock.get.mockReset();
        vi.stubEnv('HUGGINGFACE_API_TOKEN', 'test-hf-token');
        vi.stubEnv('HF_TOKEN', '');
        vi.stubEnv('HF_MUSIC_SPACE_URL', '');
        vi.stubEnv('FREE_AI_API_KEY', '');
        vi.stubEnv('FREEAI_API_KEY', '');
    });

    afterEach(() => vi.unstubAllEnvs());

    it('discovers the hosted Space API, submits lyrics and returns its audio', async () => {
        const wav = makeWav();
        axiosMock.get.mockImplementation(async url => {
            if (url.endsWith('/gradio_api/info')) return { data: spaceInfo };
            if (url.includes('/gradio_api/call/generate_music/')) {
                return { data: 'event: complete\ndata: [{"url":"/gradio_api/file=track.wav","mime_type":"audio/wav"}]\n\n' };
            }
            if (url.includes('/gradio_api/file=track.wav')) return { data: wav };
            throw new Error('Unexpected GET ' + url);
        });
        axiosMock.post.mockResolvedValueOnce({ data: { event_id: 'job-1' } });

        const result = await generateMusicTrack({ prompt: 'Warm Nigerian soul ballad', lyrics: '[Verse 1]\nOriginal lyrics' });

        expect(result.provider).toBe('huggingface');
        expect(result.mimetype).toBe('audio/wav');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][1].data.slice(0, 2)).toEqual(['Warm Nigerian soul ballad', '[Verse 1]\nOriginal lyrics']);
        expect(axiosMock.post.mock.calls[0][2].headers.Authorization).toBe('Bearer test-hf-token');
        expect(axiosMock.post.mock.calls[0][2].headers['X-HF-Authorization']).toBe('Bearer test-hf-token');
    });

    it('falls back to the documented FreeAI music endpoint when Hugging Face is unavailable', async () => {
        const wav = makeWav();
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.get.mockImplementation(async url => {
            if (url.endsWith('/gradio_api/info')) throw new Error('Hugging Face Space unavailable');
            if (url === 'https://api.free.ai/fallback-track.wav') return { data: wav };
            throw new Error('Unexpected GET ' + url);
        });
        axiosMock.post.mockResolvedValueOnce({
            data: { audio_url: 'https://api.free.ai/fallback-track.wav' }
        });

        const result = await generateMusicTrack({ prompt: 'Warm soul ballad', lyrics: 'Original full-song lyrics' });

        expect(result.provider).toBe('free-ai');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.post.mock.calls[0][0]).toBe('https://api.free.ai/v1/music/generate/');
        expect(axiosMock.post.mock.calls[0][1].duration).toBe(120);
        expect(axiosMock.post.mock.calls[0][1].lyrics).toBe('Original full-song lyrics');
    });

    it('marks a submitted Hugging Face job as consumed when polling fails', async () => {
        axiosMock.get.mockImplementation(async url => {
            if (url.endsWith('/gradio_api/info')) return { data: spaceInfo };
            if (url.includes('/gradio_api/call/generate_music/')) throw new Error('poll timeout');
            throw new Error('Unexpected GET ' + url);
        });
        axiosMock.post.mockResolvedValueOnce({ data: { event_id: 'job-2' } });

        await expect(generateMusicTrack({ prompt: 'Soul song', lyrics: 'Original lyrics' }))
            .rejects.toMatchObject({ providerRequestStarted: true });
    });

    it('falls back cleanly when Hugging Face credentials and FreeAI credentials are absent', async () => {
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        await expect(generateMusicTrack({ prompt: 'Soul song', lyrics: 'Original lyrics' }))
            .rejects.toMatchObject({ providerRequestStarted: false });
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    it('marks FreeAI quota as consumed after its provider accepts a job', async () => {
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post.mockResolvedValueOnce({ data: { job_id: 'freeai-job' } });
        axiosMock.get.mockRejectedValueOnce(new Error('status unavailable'));

        await expect(generateMusicTrack({ prompt: 'Soul song', lyrics: 'Original lyrics' }))
            .rejects.toMatchObject({ providerRequestStarted: true });
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
    });
});
