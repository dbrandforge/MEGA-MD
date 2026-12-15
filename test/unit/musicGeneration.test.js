import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { axiosMock } = vi.hoisted(() => ({ axiosMock: { post: vi.fn(), get: vi.fn() } }));
vi.mock('axios', () => ({ default: axiosMock }));

import { collectAudioReferences, extractInlineAudio, generateMusicTrack } from '../../lib/musicGeneration.js';
import { withMediaJobLock } from '../../lib/mediaJobGate.js';

function makeWav() {
    const buffer = Buffer.alloc(256);
    buffer.write('RIFF', 0, 'ascii');
    buffer.write('WAVE', 8, 'ascii');
    return buffer;
}

describe('Hugging Face ACE-Step native API with FreeAI fallback', () => {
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

    it('does not start a full-song provider while another media transfer holds the global lock', async () => {
        await withMediaJobLock('2348000000001@s.whatsapp.net', async () => {
            await expect(generateMusicTrack({
                prompt: 'Warm Nigerian soul ballad',
                lyrics: 'Original lyrics',
                senderId: '2348000000002@s.whatsapp.net'
            })).rejects.toThrow('Another media job is already processing.');
        });
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    it('submits vocal lyrics to the documented ACE-Step job API and downloads the native audio path', async () => {
        const wav = makeWav();
        axiosMock.post.mockResolvedValueOnce({ data: { job_id: 'job-1', status: 'queued' } });
        axiosMock.get
            .mockResolvedValueOnce({ data: { job_id: 'job-1', status: 'succeeded', result: { first_audio_path: '/tmp/generated_1.mp3' } } })
            .mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Warm Nigerian soul ballad', lyrics: '[Verse 1]\nOriginal lyrics' });

        expect(result.provider).toBe('huggingface');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][0]).toBe('https://ace-music-ace-step-v1-5.hf.space/v1/music/generate');
        expect(axiosMock.post.mock.calls[0][1]).toMatchObject({
            caption: 'Warm Nigerian soul ballad',
            lyrics: '[Verse 1]\nOriginal lyrics',
            task_type: 'text2music',
            vocal_language: 'en',
            audio_format: 'mp3'
        });
        expect(axiosMock.post.mock.calls[0][2].headers['X-HF-Authorization']).toBe('Bearer test-hf-token');
        expect(axiosMock.get.mock.calls[0][0]).toContain('/v1/jobs/job-1');
        expect(axiosMock.get.mock.calls[1][0]).toContain('/v1/audio?path=');
        expect(axiosMock.get.mock.calls[1][1].maxContentLength).toBe(40 * 1024 * 1024);
        expect(axiosMock.get.mock.calls[1][1].maxBodyLength).toBe(40 * 1024 * 1024);
        expect(axiosMock.get.mock.calls[1][1].timeout).toBe(90000);
    });

    it('falls back to the authenticated Gradio queue when the Space native route returns 405', async () => {
        const wav = makeWav();
        const methodNotAllowed = new Error('Method Not Allowed');
        methodNotAllowed.response = { status: 405 };
        axiosMock.post
            .mockRejectedValueOnce(methodNotAllowed)
            .mockResolvedValueOnce({ data: { event_id: 'event-123' } });
        axiosMock.get
            .mockResolvedValueOnce({ data: { named_endpoints: {
                '/generate_music': {
                    parameters: [
                        { parameter_name: 'caption' },
                        { parameter_name: 'lyrics' },
                        { parameter_name: 'audio_duration' },
                        { parameter_name: 'instrumental' }
                    ],
                    returns: [{ component: 'Audio' }]
                }
            } } })
            .mockResolvedValueOnce({ data: { dependencies: [{ id: 7, api_name: '/generate_music' }] } })
            .mockResolvedValueOnce({ data: 'event: complete\ndata: [{"path":"/tmp/gradio/generated.wav","meta":{"_type":"gradio.FileData"}}]\n\n' })
            .mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({
            prompt: 'Nigerian Afrobeats love song',
            lyrics: '[Verse 1]\nTessy, you light up my world'
        });

        expect(result.provider).toBe('huggingface');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.get.mock.calls[0][0]).toContain('/gradio_api/info');
        expect(axiosMock.get.mock.calls[1][0]).toContain('/config');
        expect(axiosMock.post.mock.calls[1][0]).toContain('/gradio_api/call/generate_music');
        expect(axiosMock.post.mock.calls[1][2].headers['X-HF-Authorization']).toBe('Bearer test-hf-token');
        expect(axiosMock.post.mock.calls[1][1]).toEqual({
            data: ['Nigerian Afrobeats love song', '[Verse 1]\nTessy, you light up my world', 120, false]
        });
        expect(axiosMock.get.mock.calls[2][0]).toContain('/gradio_api/call/generate_music/event-123');
        expect(axiosMock.get.mock.calls[3][0]).toContain('/gradio_api/file=/tmp/gradio/generated.wav');
    });

    it('extracts bounded inline audio data returned by the Gradio completion payload', () => {
        const wav = makeWav();
        const result = extractInlineAudio(['generated metadata', 'data:audio/wav;base64,' + wav.toString('base64')]);
        expect(result.audio).toEqual(wav);
        expect(result.mimetype).toBe('audio/wav');
        expect(result.extension).toBe('wav');
    });

    it('uses inline audio returned by the Gradio job without attempting a second download', async () => {
        const wav = makeWav();
        const methodNotAllowed = new Error('Method Not Allowed');
        methodNotAllowed.response = { status: 405 };
        axiosMock.post
            .mockRejectedValueOnce(methodNotAllowed)
            .mockResolvedValueOnce({ data: { event_id: 'event-inline' } });
        axiosMock.get
            .mockResolvedValueOnce({ data: { named_endpoints: {
                '/generate_music': {
                    parameters: [
                        { parameter_name: 'caption' },
                        { parameter_name: 'lyrics' },
                        { parameter_name: 'audio_duration' },
                        { parameter_name: 'instrumental' }
                    ],
                    returns: [{ component: 'Audio' }]
                }
            } } })
            .mockResolvedValueOnce({ data: { dependencies: [{ id: 7, api_name: '/generate_music' }] } })
            .mockResolvedValueOnce({ data: 'event: complete\\ndata: ["generated metadata","data:audio/wav;base64,' + wav.toString('base64') + '"]\\n\\n' });

        const result = await generateMusicTrack({
            prompt: 'Nigerian Afrobeats love song',
            lyrics: '[Verse 1]\\nTessy, you light up my world'
        });

        expect(result.provider).toBe('huggingface');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.get).toHaveBeenCalledTimes(3);
    });

    it('resolves native ACE-Step audio paths and Gradio FileData references', () => {
        expect(collectAudioReferences({ first_audio_path: '/tmp/generated_1.mp3' }))
            .toContain('/v1/audio?path=%2Ftmp%2Fgenerated_1.mp3');
        expect(collectAudioReferences({ path: '/tmp/gradio/track.wav', meta: { _type: 'gradio.FileData' } }))
            .toContain('/gradio_api/file=/tmp/gradio/track.wav');
    });

    it('uses Free.ai official music endpoint when Hugging Face submission is unavailable', async () => {
        const wav = makeWav();
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post
            .mockRejectedValueOnce(new Error('Hugging Face Space unavailable'))
            .mockResolvedValueOnce({ data: { audio_url: 'https://api.free.ai/fallback-track.wav' } });
        axiosMock.get.mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Warm instrumental soul backing', instrumental: true });

        expect(result.provider).toBe('free-ai');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.post.mock.calls[1][0]).toBe('https://api.free.ai/v1/music/generate/');
        expect(axiosMock.post.mock.calls[1][1].duration).toBe(120);
        expect(axiosMock.post.mock.calls[1][1]).not.toHaveProperty('lyrics');
        expect(axiosMock.post.mock.calls[1][2].timeout).toBe(150000);
        expect(axiosMock.post.mock.calls[1][1]).not.toHaveProperty('instrumental');
    });

    it('does not substitute generic FreeAI music output for a requested vocal full song', async () => {
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');

        await expect(generateMusicTrack({
            prompt: 'Warm soul ballad',
            lyrics: 'Original full-song lyrics',
            instrumental: false
        })).rejects.toThrow('All full-song providers failed.');
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    it('polls the exact Free.ai poll_url until a completed output_url is available', async () => {
        const wav = makeWav();
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post.mockResolvedValueOnce({
            data: {
                queued: true,
                job_id: 'freeai-job-123',
                poll_url: 'https://api.free.ai/v1/status/custom/freeai-job-123',
                estimated_wait_seconds: 1
            }
        });
        axiosMock.get
            .mockResolvedValueOnce({
                data: {
                    job_id: 'freeai-job-123',
                    status: 'completed',
                    output_url: 'https://api.free.ai/generated/song.wav'
                }
            })
            .mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Romantic instrumental Afrobeats backing', instrumental: true });

        expect(result.provider).toBe('free-ai');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.get.mock.calls[0][0]).toBe('https://api.free.ai/v1/status/custom/freeai-job-123');
        expect(axiosMock.get.mock.calls[1][0]).toBe('https://api.free.ai/generated/song.wav');
    });

    it('falls back to FreeAI documented status route when a supplied poll_url returns 404', async () => {
        const wav = makeWav();
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post.mockResolvedValueOnce({
            data: {
                job_id: 'freeai-job-404',
                poll_url: 'https://api.free.ai/v1/status/custom/freeai-job-404'
            }
        });
        const notFound = new Error('Not Found');
        notFound.response = { status: 404 };
        axiosMock.get
            .mockRejectedValueOnce(notFound)
            .mockResolvedValueOnce({
                data: {
                    job_id: 'freeai-job-404',
                    status: 'completed',
                    output_url: 'https://api.free.ai/generated/recovered.wav'
                }
            })
            .mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Warm Nigerian instrumental soul', instrumental: true });

        expect(result.provider).toBe('free-ai');
        expect(result.audio).toEqual(wav);
        expect(axiosMock.get.mock.calls[0][0]).toBe('https://api.free.ai/v1/status/custom/freeai-job-404');
        expect(axiosMock.get.mock.calls[1][0]).toBe('https://api.free.ai/v1/status/freeai-job-404/');
    });

    it('uses the documented status endpoint when FreeAI omits poll_url', async () => {
        const wav = makeWav();
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post.mockResolvedValueOnce({ data: { job_id: 'freeai-default-poll' } });
        axiosMock.get
            .mockResolvedValueOnce({
                data: {
                    job_id: 'freeai-default-poll',
                    status: 'completed',
                    output_url: 'https://api.free.ai/generated/default.wav'
                }
            })
            .mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Afrobeats instrumental', instrumental: true });

        expect(result.provider).toBe('free-ai');
        expect(axiosMock.get.mock.calls[0][0]).toBe('https://api.free.ai/v1/status/freeai-default-poll/');
        expect(result.audio).toEqual(wav);
    });

    it('uses the generic Free.ai music route for instrumental-only fallback', async () => {
        const wav = makeWav();
        vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
        vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
        axiosMock.post.mockResolvedValueOnce({ data: { audio_url: 'https://api.free.ai/instrumental.wav' } });
        axiosMock.get.mockResolvedValueOnce({ data: wav });

        const result = await generateMusicTrack({ prompt: 'Warm instrumental backing', lyrics: '', instrumental: true });

        expect(result.provider).toBe('free-ai');
        expect(result.instrumental).toBe(true);
        expect(axiosMock.post.mock.calls[0][0]).toBe('https://api.free.ai/v1/music/generate/');
        expect(axiosMock.post.mock.calls[0][1]).toEqual({ prompt: 'Warm instrumental backing', duration: 120 });
    });

    it('marks a submitted Hugging Face job as consumed when polling fails', async () => {
        axiosMock.post.mockResolvedValueOnce({ data: { job_id: 'job-2' } });
        axiosMock.get.mockRejectedValueOnce(new Error('poll timeout'));

        await expect(generateMusicTrack({ prompt: 'Soul song', lyrics: 'Original lyrics' }))
            .rejects.toMatchObject({ providerRequestStarted: true });
    });

    it('fails clearly when both provider credentials are absent', async () => {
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

        await expect(generateMusicTrack({ prompt: 'Soul instrumental', instrumental: true }))
            .rejects.toMatchObject({ providerRequestStarted: true });
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][0]).toBe('https://api.free.ai/v1/music/generate/');
    });
});
