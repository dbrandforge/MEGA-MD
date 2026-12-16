import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { isUsefulAutomaticAnswer, buildConversationPrompt, buildFallbackPrompt, shouldUseLiveSearchForMessage, askFastAI, interpretCreatorCommand, isFalseVoiceCapabilityClaim } from '../../lib/aiService.js';

vi.mock('axios', () => ({ default: { post: vi.fn(), get: vi.fn() } }));

describe('bounded automatic AI provider failover', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalGroqKey = process.env.GROQ_API_KEY;

  beforeEach(() => {
    vi.resetAllMocks();
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    delete process.env.GROQ_API_KEY;
  });

  afterEach(() => {
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalGroqKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalGroqKey;
  });

  it('falls through to the first backup when Gemini times out', async () => {
    axios.post.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }));
    axios.get.mockResolvedValueOnce({ data: { data: { response: 'Photosynthesis is the process by which green plants use sunlight to make food from water and carbon dioxide.' } } });

    const answer = await askFastAI('What is photosynthesis?', { timeoutMs: 5000 });

    expect(answer).toContain('Photosynthesis');
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get.mock.calls[0][1].timeout).toBeLessThanOrEqual(1100);
    expect(axios.get.mock.calls[0][0].length).toBeLessThan(12000);
  });


  it('uses Groq as the fast independent fallback after Gemini fails', async () => {
    process.env.GROQ_API_KEY = 'test-groq-key';
    axios.post
      .mockRejectedValueOnce(Object.assign(new Error('Gemini timeout'), { code: 'ECONNABORTED' }))
      .mockResolvedValueOnce({
        data: { choices: [{ message: { content: 'Photosynthesis is how green plants use sunlight to convert water and carbon dioxide into sugars and oxygen.' } }] }
      });

    const answer = await askFastAI('What is photosynthesis?', { timeoutMs: 7500 });

    expect(answer).toContain('Photosynthesis');
    expect(axios.post).toHaveBeenCalledTimes(2);
    expect(axios.post.mock.calls[1][0]).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(axios.post.mock.calls[1][1].model).toBe('openai/gpt-oss-20b');
    expect(axios.post.mock.calls[1][2].headers.Authorization).toBe('Bearer test-groq-key');
  });

  it('caps simultaneous automatic AI requests to protect the bot process', async () => {
    const pending = [];
    axios.post.mockImplementation(() => new Promise(resolve => pending.push(() => resolve({
      data: { candidates: [{ content: { parts: [{ text: 'Photosynthesis is how green plants use sunlight to make food from water and carbon dioxide.' }] } }] }
    }))));
    const requests = [
      askFastAI('What is photosynthesis?', { timeoutMs: 5000 }),
      askFastAI('Explain photosynthesis.', { timeoutMs: 5000 }),
      askFastAI('How do plants make food?', { timeoutMs: 5000 })
    ];
    await expect(askFastAI('Define photosynthesis.', { timeoutMs: 5000 }))
      .rejects.toMatchObject({ code: 'AI_CAPACITY' });
    expect(axios.post).toHaveBeenCalledTimes(3);
    pending.forEach(resolve => resolve());
    await expect(Promise.all(requests)).resolves.toHaveLength(3);
  });

  it('reserves one additional automatic-AI slot for the root creator', async () => {
    const pending = [];
    axios.post.mockImplementation(() => new Promise(resolve => pending.push(() => resolve({
      data: { candidates: [{ content: { parts: [{ text: 'Photosynthesis is how plants use light to make food.' }] } }] }
    }))));
    const requests = [
      askFastAI('What is photosynthesis?', { timeoutMs: 5000 }),
      askFastAI('Explain photosynthesis.', { timeoutMs: 5000 }),
      askFastAI('How do plants make food?', { timeoutMs: 5000 })
    ];
    const creatorRequest = askFastAI('Explain the same topic clearly.', { timeoutMs: 15000, creatorMode: true });

    expect(axios.post).toHaveBeenCalledTimes(4);
    await expect(askFastAI('Another normal request.', { timeoutMs: 5000 }))
      .rejects.toMatchObject({ code: 'AI_CAPACITY' });
    await expect(askFastAI('A second creator request.', { timeoutMs: 15000, creatorMode: true }))
      .rejects.toMatchObject({ code: 'AI_CAPACITY' });

    pending.forEach(resolve => resolve());
    await expect(Promise.all([...requests, creatorRequest])).resolves.toHaveLength(4);
  });

  it('uses the existing Free.ai self-hosted Qwen model only as the root creator last resort', async () => {
    const originalFreeAiKey = process.env.FREE_AI_API_KEY;
    const originalFreeAiAlias = process.env.FREEAI_API_KEY;
    process.env.FREE_AI_API_KEY = 'test-freeai-key';
    delete process.env.FREEAI_API_KEY;
    try {
      const overloaded = Object.assign(new Error('service overloaded'), { response: { status: 503 } });
      axios.post
        .mockRejectedValueOnce(overloaded)
        .mockRejectedValueOnce(overloaded)
        .mockResolvedValueOnce({
          data: { choices: [{ message: { content: 'The filter can be explained by separating model policy, application checks and provider failures.' } }] }
        });
      axios.get
        .mockRejectedValueOnce(new Error('backup provider one unavailable'))
        .mockRejectedValueOnce(new Error('backup provider two unavailable'));

      const answer = await askFastAI('Explain why an AI filter may reject a question.', {
        timeoutMs: 15000,
        creatorMode: true
      });

      expect(answer).toContain('application checks');
      expect(axios.post).toHaveBeenCalledTimes(3);
      expect(axios.post.mock.calls[2][0]).toBe('https://api.free.ai/v1/chat/');
      expect(axios.post.mock.calls[2][1].model).toBe('qwen7b');
      expect(axios.post.mock.calls[2][2].headers.Authorization).toBe('Bearer test-freeai-key');
    } finally {
      if (originalFreeAiKey === undefined) delete process.env.FREE_AI_API_KEY;
      else process.env.FREE_AI_API_KEY = originalFreeAiKey;
      if (originalFreeAiAlias === undefined) delete process.env.FREEAI_API_KEY;
      else process.env.FREEAI_API_KEY = originalFreeAiAlias;
    }
  });

  it('does not call a second backup after the first backup succeeds', async () => {
    axios.post.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    axios.get.mockResolvedValueOnce({ data: { data: { response: 'Photosynthesis allows green plants to convert light energy, water and carbon dioxide into glucose and oxygen.' } } });

    await askFastAI('Explain photosynthesis.', { timeoutMs: 5000 });

    expect(axios.get).toHaveBeenCalledTimes(1);
  });
});


  it('uses a compact contextual prompt for legacy GET failover providers', () => {
    const prompt = buildFallbackPrompt('Why did that happen?', [
      { name: 'User', text: 'I was asking about the project.' },
      { name: 'Forge Bot', text: 'We were discussing the deployment.' }
    ], 'Relevant project context', 'english');
    expect(prompt).toContain('RECENT CONVERSATION');
    expect(prompt).toContain('Relevant project context');
    expect(prompt).toContain('CURRENT MESSAGE');
    expect(prompt.length).toBeLessThanOrEqual(2600);
  });


describe('creator command interpretation against the live registry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = 'test-gemini-key';
  });

  it('only returns a command that exists in the supplied registry', async () => {
    axios.post.mockResolvedValueOnce({
      data: { candidates: [{ content: { parts: [{ text: JSON.stringify({
        command: 'grouplock', args: ['quicklock', 'now', '60m'],
        confidence: 0.97, clarification: '', scope: 'current-chat'
      }) }] } }] }
    });
    const result = await interpretCreatorCommand('lock the group for an hour', [{
      command: 'grouplock', aliases: [], description: 'Lock or unlock the group',
      usage: '.grouplock lock|unlock', groupOnly: true
    }]);
    expect(result).toMatchObject({
      command: 'grouplock', args: ['quicklock', 'now', '60m'], confidence: 0.97
    });
    expect(axios.post.mock.calls[0][1].generationConfig.responseMimeType).toBe('application/json');
    expect(axios.post.mock.calls[0][2].timeout).toBe(5000);
    expect(axios.post.mock.calls[0][1].contents[0].parts[0].text).toContain('ongoing ordinary conversation');
    expect(axios.post.mock.calls[0][1].contents[0].parts[0].text).toContain('adminOnly');
  });

  it('returns a clarification instead of silently dropping an ambiguous creator instruction', async () => {
    axios.post.mockResolvedValueOnce({
      data: { candidates: [{ content: { parts: [{ text: JSON.stringify({
        command: '', args: [], confidence: 0.2,
        clarification: 'Which game should I start?', scope: 'current-chat'
      }) }] } }] }
    });
    await expect(interpretCreatorCommand('start the game', [{
      command: 'trivia', aliases: [], description: 'Start trivia',
      usage: '.trivia', groupOnly: true
    }])).resolves.toMatchObject({
      action: 'clarify',
      clarification: 'Which game should I start?'
    });
  });

  it('rejects invented commands and low-confidence interpretations', async () => {
    axios.post.mockResolvedValueOnce({
      data: { candidates: [{ content: { parts: [{ text: JSON.stringify({
        command: 'invented-command', args: [], confidence: 0.99
      }) }] } }] }
    });
    await expect(interpretCreatorCommand('do something unsupported', [{
      command: 'grouplock', aliases: [], description: 'Group lock'
    }])).resolves.toBeNull();

    axios.post.mockResolvedValueOnce({
      data: { candidates: [{ content: { parts: [{ text: JSON.stringify({
        command: 'grouplock', args: [], confidence: 0.4
      }) }] } }] }
    });
    await expect(interpretCreatorCommand('maybe lock it', [{
      command: 'grouplock', aliases: [], description: 'Group lock'
    }])).resolves.toBeNull();
  });
});

describe('Forge Guard conversation style instructions', () => {
  it('does not steer casual conversations toward business by default', () => {
    const prompt = buildConversationPrompt('I came to check if you are alive');
    expect(prompt).toContain('Do not assume every conversation is about business');
    expect(prompt).toContain('Do not end every reply with a question');
  });

  it('uses individual preferences and keeps group context scoped', () => {
    const prompt = buildConversationPrompt('How far?', [], 'GROUP CONVERSATION MODE: MATURED MINDED.');
    expect(prompt).toContain('Adapt to the individual using confirmed profile preferences');
    expect(prompt).toContain('Do not infer personality, sexual interests or comfort from gender or stereotypes');
    expect(prompt).toContain('Matured Minded Room is adult-oriented');
  });
});

describe('Gemini automatic-answer relevance checks', () => {
  it('accepts an examples answer even when the first word of the question is not repeated', () => {
    const answer = 'Examples of plants that use photosynthesis include maize, rice, tomato, beans, mango trees and grasses. They use sunlight, water and carbon dioxide to make sugars for growth.';
    expect(isUsefulAutomaticAnswer('Example of plants that benefit from this are?', answer)).toBe(true);
  });

  it('accepts a concise list of marketing processes', () => {
    const answer = 'The main processes include market research, segmentation, targeting, positioning, product planning, pricing, promotion, distribution and performance evaluation.';
    expect(isUsefulAutomaticAnswer('Proces involved in marketing are?', answer)).toBe(true);
  });

  it('does not mistake creator or clock context for evidence that a greeting answers a definition', () => {
    const systemContext = 'AUTHORITATIVE CURRENT LOCAL TIME: Monday, Lagos. CURRENT SENDER IDENTITY: verified Creator Forge.';
    expect(isUsefulAutomaticAnswer('What is marketing?', 'Morning, Forge. What are we building or breaking today?', systemContext)).toBe(false);
    expect(isUsefulAutomaticAnswer('What is marketing?', 'Marketing is the process of identifying customer needs and creating, communicating and delivering value to satisfy them.', systemContext)).toBe(true);
  });

  it('continues to reject explicit non-answers and filler', () => {
    expect(isUsefulAutomaticAnswer('What is photosynthesis?', "I couldn't produce a reliable answer to that just now. Please try again shortly.")).toBe(false);
    expect(isUsefulAutomaticAnswer('What is marketing?', 'Interesting, tell me more about what you mean.')).toBe(false);
  });

  it('treats Nigerian conversational greetings as banter, including tagged messages', () => {
    expect(isUsefulAutomaticAnswer('My guy how far', 'I dey alright, my guy. How body?')).toBe(true);
    expect(isUsefulAutomaticAnswer('@The BrandForge what\'s popping', 'All good here, my guy. What\'s happening with you?')).toBe(true);
  });

  it('accepts developed answers that explain a factual question semantically', () => {
    const answer = 'Photosynthesis is how green plants make their own food. Their leaves capture light energy and use it to turn water and carbon dioxide into sugar, releasing oxygen in the process.';
    expect(isUsefulAutomaticAnswer('Explain how plants make food?', answer)).toBe(true);
  });
});

describe('Sticker reaction mode', () => {
  it('never routes sticker-originated turns through live web search', () => {
    expect(shouldUseLiveSearchForMessage({ mediaType: 'sticker' })).toBe(false);
    expect(shouldUseLiveSearchForMessage({ mediaType: 'voice' })).toBe(true);
    expect(shouldUseLiveSearchForMessage({})).toBe(true);
  });

  it('instructs sticker replies to be brief, contextual and free of citations or URLs', () => {
    const prompt = buildConversationPrompt('The user sent a sticker. Visual description: a surprised cartoon face.', [], '', 'english', 'sticker');
    expect(prompt).toContain('STICKER REACTION MODE (MANDATORY)');
    expect(prompt).toContain('Do not perform web research');
    expect(prompt).toContain('or include URLs');
    expect(prompt).toContain('usually one natural sentence');
    expect(prompt).toContain('Never say “this sticker shows”');
    expect(prompt).toContain('Respond to the person as if they had made a conversational remark');
  });

  it('teaches voice-mode responses that Forge Guard can send WhatsApp voice notes', () => {
    const prompt = buildConversationPrompt('Can you abuse Jason using voice note?', [], '', 'english', 'voice');
    expect(prompt).toContain('Forge Guard can generate and send WhatsApp voice notes');
    expect(prompt).toContain('Never claim you are text-only');
    expect(prompt).toContain('Do not say “I can type it instead”');
  });

  it('detects false text-only capability claims before audio delivery', () => {
    expect(isFalseVoiceCapabilityClaim("I'm strictly text-based. No voice notes from this end.")).toBe(true);
    expect(isFalseVoiceCapabilityClaim("I can't send voice notes.")).toBe(true);
    expect(isFalseVoiceCapabilityClaim('Here is the spoken answer.')).toBe(false);
  });

  it('keeps normal conversational prompts unchanged', () => {
    const prompt = buildConversationPrompt('What is marketing?');
    expect(prompt).not.toContain('STICKER REACTION MODE');
  });
});


describe('root creator answer priority and conversational relevance', () => {
  it('accepts concise developed answers that paraphrase a knowledge question', () => {
    expect(isUsefulAutomaticAnswer(
      'Why do AI filters sometimes block legitimate requests?',
      'AI filters can misread requests and block legitimate questions when the context is missing or unclear.'
    )).toBe(true);
  });

  it('accepts concise definitions and direct yes-or-no answers', () => {
    expect(isUsefulAutomaticAnswer('What is artificial intelligence?', 'AI is the simulation of human intelligence by machines.')).toBe(true);
    expect(isUsefulAutomaticAnswer('Can a filter make a mistake?', 'Yes, it can.')).toBe(true);
  });

  it('rejects the recurring unrelated Abeg how is life topic reset', () => {
    expect(isUsefulAutomaticAnswer(
      'It has been a long time since I caught a crush on someone.',
      "Abeg, how's life?"
    )).toBe(false);
  });

  it('allows a root creator answer through the ordinary-member relevance heuristic', () => {
    expect(isUsefulAutomaticAnswer(
      'Can the filter be bypassed when a user urgently needs information?',
      'A reliable answer should explain what the filter does, when it can be challenged, and what alternatives remain.',
      '',
      { creatorMode: true }
    )).toBe(true);
  });

  it('does not let creator mode accept empty, explicit failure, or canned filler replies', () => {
    expect(isUsefulAutomaticAnswer('Explain this topic.', '', '', { creatorMode: true })).toBe(false);
    expect(isUsefulAutomaticAnswer('Explain this topic.', "I couldn't produce a reliable answer to that just now.", '', { creatorMode: true })).toBe(false);
    expect(isUsefulAutomaticAnswer('Continue our conversation.', "Abeg, how's life?", '', { creatorMode: true })).toBe(false);
  });

  it('adds a high-priority root creator instruction to both AI prompts', () => {
    expect(buildConversationPrompt('Explain the issue.', [], '', 'english', 'conversation', true))
      .toContain('VERIFIED ROOT CREATOR MODE (HIGH PRIORITY)');
    expect(buildConversationPrompt('Can a filter be bypassed?', [], '', 'english', 'conversation', true))
      .toContain('Do not coach users to bypass safeguards');
    expect(buildFallbackPrompt('Explain the issue.', [], '', 'english', 'conversation', true))
      .toContain('VERIFIED ROOT CREATOR MODE');
  });

  it('tries Gemini 3.8 Flash after the configured Flash-Lite model returns 503', async () => {
    const originalModel = process.env.GEMINI_MODEL;
    const originalFallback = process.env.GEMINI_FALLBACK_MODEL;
    const originalFreeAiKey = process.env.FREE_AI_API_KEY;
    const originalFreeAiAlias = process.env.FREEAI_API_KEY;
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    process.env.GEMINI_FALLBACK_MODEL = 'gemini-3.8-flash';
    process.env.FREE_AI_API_KEY = '';
    process.env.FREEAI_API_KEY = '';
    try {
      const overloaded = Object.assign(new Error('service overloaded'), {
        response: { status: 503 }
      });
      axios.post
        .mockRejectedValueOnce(overloaded)
        .mockResolvedValueOnce({
          data: { candidates: [{ content: { parts: [{ text: 'An AI filter evaluates a request against application and model rules. It can reject legitimate questions when context is missing or the classifier is too broad.' }] } }] }
        });

      const answer = await askFastAI('Explain the issue.', { timeoutMs: 15000, creatorMode: true });

      expect(answer).toContain('An AI filter evaluates a request');
      const geminiCalls = axios.post.mock.calls
        .filter(call => String(call[0]).includes('generativelanguage.googleapis.com/v1beta/models/'));
      expect(geminiCalls.some(call => String(call[0]).includes('/gemini-3.5-flash-lite:generateContent'))).toBe(true);
      expect(geminiCalls.some(call => String(call[0]).includes('/gemini-3.8-flash:generateContent'))).toBe(true);
    } finally {
      if (originalModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = originalModel;
      if (originalFallback === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
      else process.env.GEMINI_FALLBACK_MODEL = originalFallback;
      if (originalFreeAiKey === undefined) delete process.env.FREE_AI_API_KEY;
      else process.env.FREE_AI_API_KEY = originalFreeAiKey;
      if (originalFreeAiAlias === undefined) delete process.env.FREEAI_API_KEY;
      else process.env.FREEAI_API_KEY = originalFreeAiAlias;
    }
  });
});
