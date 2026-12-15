import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { axiosMock, spawnMock } = vi.hoisted(() => ({ axiosMock: { post: vi.fn() }, spawnMock: vi.fn() }));
vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('node:child_process', () => ({ spawn: spawnMock }));
vi.mock('../../lib/lightweight_store.js', () => ({
    default: { getSetting: vi.fn(async () => 'female') }
}));

import { generateVoiceReply } from '../../lib/voiceReplies.js';
import { withMediaJobLock } from '../../lib/mediaJobGate.js';
function mockFfmpeg() {
    spawnMock.mockImplementation(() => {
        const child = new EventEmitter();
        child.stdout = new EventEmitter();
        child.stdin = { end: vi.fn(() => {
            const ogg = Buffer.alloc(160);
            ogg.write('OggS', 0, 'ascii');
            queueMicrotask(() => { child.stdout.emit('data', ogg); child.emit('close', 0); });
        }) };
        return child;
    });
}


function makeWav() {
    const buffer = Buffer.alloc(48);
    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(40, 4);
    buffer.write('WAVE', 8, 'ascii');
    buffer.write('fmt ', 12, 'ascii');
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(24000, 24);
    buffer.writeUInt32LE(48000, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36, 'ascii');
    buffer.writeUInt32LE(4, 40);
    buffer.writeInt16LE(0, 44);
    buffer.writeInt16LE(0, 46);
    return buffer;
}

describe('Gemini TTS voice provider routing', () => {
    it('does not overlap voice synthesis with an active music/download media job', async () => {
        await withMediaJobLock('2348000000001@s.whatsapp.net', async () => {
            await expect(generateVoiceReply('Hey mama, good morning.', {
                senderId: '2348000000002@s.whatsapp.net'
            })).rejects.toThrow('Another media job is already processing.');
        });
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    beforeEach(() => {
        axiosMock.post.mockReset();
        spawnMock.mockReset();
        mockFfmpeg();
        vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
        vi.stubEnv('GEMINI_TTS_MODEL', '');
        vi.stubEnv('GROQ_API_KEY', 'test-groq-key');
        vi.stubEnv('GROQ_TTS_ENABLED', 'true');
    });

    afterEach(() => vi.unstubAllEnvs());

    it('uses Gemini 3.8 Flash-Lite TTS first for ordinary spoken replies', async () => {
        const wav = makeWav();
        axiosMock.post.mockResolvedValueOnce({
            data: { output_audio: { data: wav.toString('base64') } }
        });

        const result = await generateVoiceReply('Explain Nigerian politics clearly.');

        expect(result.provider).toBe('gemini');
        expect(result.voice).toBe('Kore');
        expect(result.audio.subarray(0, 4).toString('ascii')).toBe('OggS');
        expect(result.mimetype).toBe('audio/ogg; codecs=opus');
        const [url, body, config] = axiosMock.post.mock.calls[0];
        expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
        expect(body.model).toBe('gemini-3.8-flash-lite-tts');
        expect(body.input[0].content[0].text).toContain('Explain Nigerian politics');
        expect(config.headers['x-goog-api-key']).toBe('test-gemini-key');
    });

    it('falls back to Groq when Gemini is unavailable', async () => {
        const wav = makeWav();
        axiosMock.post
            .mockRejectedValueOnce(new Error('Gemini temporarily unavailable'))
            .mockResolvedValueOnce({ data: wav });

        const result = await generateVoiceReply('Explain marketing in a voice note.');

        expect(result.provider).toBe('groq');
        expect(result.fallbackFrom).toBe('gemini');
        expect(axiosMock.post).toHaveBeenCalledTimes(2);
        expect(axiosMock.post.mock.calls[0][0]).toContain('generativelanguage.googleapis.com');
        expect(axiosMock.post.mock.calls[1][0]).toContain('api.groq.com');
    });

    it('keeps short sing-song fallback on Groq instead of misusing full-song Gemini TTS', async () => {
        const wav = makeWav();
        axiosMock.post.mockResolvedValueOnce({ data: wav });

        const result = await generateVoiceReply('Original song lyrics', { singing: true });

        expect(result.provider).toBe('groq');
        expect(result.singing).toBe(true);
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][0]).toContain('api.groq.com');
    });

    it('does not call paid Groq TTS unless explicitly enabled', async () => {
        vi.stubEnv('GROQ_TTS_ENABLED', 'false');
        axiosMock.post.mockRejectedValueOnce(new Error('Gemini temporarily unavailable'));

        await expect(generateVoiceReply('A short spoken reply.'))
            .rejects.toMatchObject({ code: 'GROQ_TTS_DISABLED' });
        expect(axiosMock.post).toHaveBeenCalledTimes(1);
        expect(axiosMock.post.mock.calls[0][0]).toContain('generativelanguage.googleapis.com');
    });

    it('falls back to Groq when the Gemini key is absent', async () => {
        vi.stubEnv('GEMINI_API_KEY', '');
        const wav = makeWav();
        axiosMock.post.mockResolvedValueOnce({ data: wav });

        const result = await generateVoiceReply('A short voice reply.');

        expect(result.provider).toBe('groq');
        expect(result.fallbackFrom).toBe('gemini');
    });
});
