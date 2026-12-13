import { describe, expect, it, vi } from 'vitest';
import { generateVoiceReply, extractUserLyrics, buildSongLyricsPrompt, buildOrpheusInput, isSingingRequest, isVoiceReplyRequest, shouldReplyWithVoice, splitSpeechText } from '../../lib/voiceReplies.js';

vi.mock('../../lib/lightweight_store.js', () => ({ default: { getSetting: vi.fn(async () => 'female') } }));

describe('Forge Guard explicit voice and singing requests', () => {
    it('only switches to voice when the user explicitly asks', () => {
        expect(isVoiceReplyRequest('Reply with voice')).toBe(true);
        expect(isVoiceReplyRequest('Say it as a voice note')).toBe(true);
        expect(isVoiceReplyRequest('Please answer with audio')).toBe(true);
        expect(isVoiceReplyRequest('What is branding?')).toBe(false);
        expect(isVoiceReplyRequest("I don't want a voice note reply")).toBe(false);
        expect(isVoiceReplyRequest('Send audio')).toBe(true);
        expect(isVoiceReplyRequest('Explain marketing with a voice note')).toBe(true);
        expect(isVoiceReplyRequest('Tell me what branding means as a voice note')).toBe(true);
        expect(isVoiceReplyRequest('Give me a spoken explanation of branding')).toBe(true);
        expect(isVoiceReplyRequest('Give me a spoken answer')).toBe(true);
        expect(isVoiceReplyRequest('Explain marketing in writing, no audio')).toBe(false);
    });

    it('automatically selects voice output for incoming voice notes', () => {
        expect(shouldReplyWithVoice('What time is it?', 'voice')).toBe(true);
        expect(shouldReplyWithVoice('What time is it?', 'image')).toBe(false);
        expect(shouldReplyWithVoice('Explain marketing with a voice note', '')).toBe(true);
    });

    it('recognizes singing requests and extracts user-supplied lyrics', () => {
        expect(isSingingRequest('Sing for me')).toBe(true);
        expect(isSingingRequest('Sing a love song with the name Empire')).toBe(true);
        expect(isSingingRequest('Sing a hip hop song')).toBe(true);
        expect(isSingingRequest('Sing a song for Tessy')).toBe(true);
        expect(isSingingRequest('Please do not sing a song')).toBe(false);
        expect(isSingingRequest('Make a song for Tessy')).toBe(true);
        expect(isSingingRequest('Compose an Afrobeats track')).toBe(true);
        expect(isSingingRequest('Sing this: Happy birthday to you, my friend')).toBe(true);
        expect(isSingingRequest("Don't sing this")).toBe(false);
        expect(extractUserLyrics('Sing this: Happy birthday to you, my friend')).toBe('Happy birthday to you, my friend');
        expect(extractUserLyrics('Sing for me')).toBe('');
    });

    it('preserves the actual song request, including names and genre, in the lyrics prompt', () => {
        const prompt = buildSongLyricsPrompt('Sing a love song with the name Empire');
        expect(prompt).toContain('USER SONG REQUEST: Sing a love song with the name Empire');
        expect(prompt).toContain('Include each requested name exactly as written');
        expect(buildSongLyricsPrompt('Sing this', 'My own lyrics here')).toContain('My own lyrics here');
    });

    it('builds a dedicated Orpheus singsong prompt for song-to-voice-note fallback', () => {
        const result = buildOrpheusInput('[Verse 1] Hello Empire\n[Chorus] Sing with me tonight', { singing: true });
        expect(result.direction).toBe('[singsong] ');
        expect(result.text).toBe('[singsong] Hello Empire. Sing with me tonight');
        expect(result.text).not.toContain('[Verse 1]');
        expect(result.text).not.toContain('[Chorus]');
    });

    it('keeps ordinary spoken replies in the normal speech direction', () => {
        const result = buildOrpheusInput('Explain marketing clearly.');
        expect(result.direction).toContain('clear, natural standard English pronunciation');
        expect(result.text).toContain('Explain marketing clearly.');
        expect(result.text).not.toContain('[singsong]');
    });

    it('splits speech into provider-safe chunks without losing words', () => {
        const text = 'one two three four five six seven eight nine ten';
        const chunks = splitSpeechText(text, 12);
        expect(chunks.every(chunk => chunk.length <= 12)).toBe(true);
        expect(chunks.join(' ')).toBe(text);
    });
});


describe('voice replies never consume Free.ai TTS credits as a fallback', () => {
    it('stops after Groq TTS fails instead of calling Free.ai', async () => {
        const axios = (await import('axios')).default;
        const originalPost = axios.post;
        const originalGet = axios.get;
        axios.post = vi.fn().mockRejectedValue(new Error('Groq unavailable'));
        axios.get = vi.fn();
        vi.stubEnv('GROQ_API_KEY', 'test-groq-key');
        vi.stubEnv('FREE_AI_API_KEY', 'test-free-ai-key');
        try {
            await expect(generateVoiceReply('A short test reply')).rejects.toThrow('Groq unavailable');
            expect(axios.post).toHaveBeenCalledTimes(1);
            expect(axios.post.mock.calls[0][0]).toContain('api.groq.com');
            expect(axios.get).not.toHaveBeenCalled();
        } finally {
            axios.post = originalPost;
            axios.get = originalGet;
            vi.unstubAllEnvs();
        }
    });
});
