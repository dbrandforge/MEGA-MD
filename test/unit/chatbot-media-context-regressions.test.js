import { describe, expect, it } from 'vitest';
import { shouldReplyWithVoice } from '../../lib/voiceReplies.js';
import { shouldUseConversationHistory } from '../../lib/chatbotConversationMemory.js';
import { collectAudioReferences } from '../../lib/musicGeneration.js';

describe('Forge Guard voice, context and media regressions', () => {
  it('automatically selects spoken output for incoming voice notes', () => {
    expect(shouldReplyWithVoice('What time is it?', 'voice')).toBe(true);
    expect(shouldReplyWithVoice('What is marketing?', '')).toBe(false);
    expect(shouldReplyWithVoice('Explain marketing with a voice note', '')).toBe(true);
  });

  it('does not carry unrelated history into a standalone new question', () => {
    const history = [{ name: 'You', text: 'Tell me about football.' }, { name: 'Forge Bot', text: 'Football is a team sport.' }];
    expect(shouldUseConversationHistory('What is business?', history)).toBe(false);
    expect(shouldUseConversationHistory('Explain marketing', history)).toBe(false);
  });

  it('retains context for clear follow-ups and answers to a direct question', () => {
    const history = [{ name: 'You', text: 'What is branding?' }, { name: 'Forge Bot', text: 'Branding is how a business is perceived. Would you like an example?' }];
    expect(shouldUseConversationHistory('Why?', history)).toBe(true);
    expect(shouldUseConversationHistory('Yes please', history)).toBe(true);
    expect(shouldUseConversationHistory('Tell me more', history)).toBe(true);
  });

  it('retrieves Gradio relative file URLs even when the URL has no extension', () => {
    const refs = collectAudioReferences([{ url: '/gradio_api/file=audio-123', mime_type: 'audio/wav' }]);
    expect(refs).toContain('/gradio_api/file=audio-123');
  });

  it('converts Gradio server-side audio paths into downloadable file endpoint references', () => {
    const refs = collectAudioReferences([{ path: '/tmp/gradio/abc/track.wav', orig_name: 'track.wav' }]);
    expect(refs).toContain('/gradio_api/file=/tmp/gradio/abc/track.wav');
  });
  it('recognizes absolute Gradio file URLs even when they have no extension metadata', () => {
    const refs = collectAudioReferences([{ url: 'https://forge-music.hf.space/gradio_api/file=/tmp/gradio/track', meta: { _type: 'gradio.FileData' } }]);
    expect(refs).toContain('https://forge-music.hf.space/gradio_api/file=/tmp/gradio/track');
  });
});
