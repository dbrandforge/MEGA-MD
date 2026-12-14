import { describe, expect, it } from 'vitest';
import {
    extractUserLyrics,
    buildSongLyricsPrompt,
    isSingingRequest,
    isVoiceReplyRequest,
    splitSpeechText
} from '../../lib/voiceReplies.js';

describe('Forge Guard explicit voice and singing requests', () => {
    it('only switches to voice when the user explicitly asks', () => {
        expect(isVoiceReplyRequest('Reply with voice')).toBe(true);
        expect(isVoiceReplyRequest('Say it as a voice note')).toBe(true);
        expect(isVoiceReplyRequest('Please answer with audio')).toBe(true);
        expect(isVoiceReplyRequest('What is branding?')).toBe(false);
        expect(isVoiceReplyRequest("I don't want a voice note reply")).toBe(false);
        expect(isVoiceReplyRequest('Send audio')).toBe(true);
    });

    it('recognizes singing requests and extracts user-supplied lyrics', () => {
        expect(isSingingRequest('Sing for me')).toBe(true);
        expect(isSingingRequest('Sing a love song with the name Empire')).toBe(true);
        expect(isSingingRequest('Sing this: Happy birthday to you, my friend')).toBe(true);
        expect(isSingingRequest("Don't sing this")).toBe(false);
        expect(extractUserLyrics('Sing this: Happy birthday to you, my friend')).toBe('Happy birthday to you, my friend');
        expect(extractUserLyrics('Sing for me')).toBe('');
        expect(buildSongLyricsPrompt('Sing a love song with the name Empire')).toContain('2–3 minutes');
        expect(buildSongLyricsPrompt('Sing a love song with the name Empire')).toContain('[Final Chorus]');
        expect(buildSongLyricsPrompt('Sing this: My own original lyric line', 'My own original lyric line')).toContain('My own original lyric line');
    });

    it('splits speech into provider-safe chunks without losing words', () => {
        const text = 'one two three four five six seven eight nine ten';
        const chunks = splitSpeechText(text, 12);
        expect(chunks.every(chunk => chunk.length <= 12)).toBe(true);
        expect(chunks.join(' ')).toBe(text);
    });
});
