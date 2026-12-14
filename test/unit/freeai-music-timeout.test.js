import { afterEach, describe, expect, it, vi } from 'vitest';

const { axiosMock } = vi.hoisted(() => ({ axiosMock: { post: vi.fn(), get: vi.fn() } }));
vi.mock('axios', () => ({ default: axiosMock }));
import { generateWithFreeAi } from '../../lib/musicGeneration.js';

describe('FreeAI music provider timeout and quota safety', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    axiosMock.post.mockReset();
    axiosMock.get.mockReset();
  });

  it('uses a short async submission timeout and preserves quota safety on an ambiguous timeout', async () => {
    vi.stubEnv('FREE_AI_API_KEY', 'test-freeai-key');
    const timeout = Object.assign(new Error('request timed out'), { code: 'ECONNABORTED' });
    axiosMock.post.mockRejectedValueOnce(timeout);
    await expect(generateWithFreeAi({ prompt: 'A test song', lyrics: 'Original test lyrics', instrumental: false }))
      .rejects.toMatchObject({ providerRequestStarted: true, code: 'ECONNABORTED' });
    expect(axiosMock.post).toHaveBeenCalledTimes(1);
    expect(axiosMock.post.mock.calls[0][2].timeout).toBe(150000);
  });
});
