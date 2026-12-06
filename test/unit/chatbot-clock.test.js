import { describe, expect, it } from 'vitest';
import { getLagosClockReply, getLagosClockContext } from '../../plugins/chatbot.js';

describe('Lagos clock answers', () => {
  it('answers date and time together using Africa/Lagos timezone', () => {
    const result = getLagosClockReply("What is today's date and current time?", new Date('2026-11-08T09:55:00.000Z'));
    expect(result).toContain('Sunday, 8 November 2026');
    expect(result).toContain('10:55 am WAT (UTC+1)');
  });
  it('answers a Lagos time query without requiring web search', () => {
    const result = getLagosClockReply('What is the current time in Lagos Nigeria?', new Date('2026-11-08T09:55:00.000Z'));
    expect(result).toContain('10:55 am WAT (UTC+1)');
  });
  it('answers the same clock query in Nigerian Pidgin and Yoruba', () => {
    const now = new Date('2026-11-08T09:55:00.000Z');
    expect(getLagosClockReply('Wetin be the time for Lagos now?', now, 'pidgin')).toContain('Time for Lagos');
    expect(getLagosClockReply('Àkókò mélòó ni ní Èkó báyìí?', now, 'yoruba')).toContain('Àkókò ní Èkó');
    expect(getLagosClockReply('Ọjọ́ mélòó ni lónìí?', now, 'yoruba')).toContain('Òní ni');
  });
  it('supplies a live authoritative Lagos timestamp for ordinary AI conversations', () => {
    const context = getLagosClockContext(new Date('2026-12-09T14:30:00.000Z'));
    expect(context).toContain('Wednesday, 9 December 2026');
    expect(context).toContain('3:30:00 pm WAT (UTC+1)');
    expect(context).toContain('Never infer the weekday or time from conversation history');
  });
  it('does not intercept unrelated current-information questions', () => {
    expect(getLagosClockReply('Who is the president of Nigeria?')).toBeNull();
  });
});
