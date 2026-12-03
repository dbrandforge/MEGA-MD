import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockStore = vi.hoisted(() => {
  const values = new Map();
  return {
    values,
    getSettingOrThrow: vi.fn(async (chatId,key) => values.get(chatId+':'+key) ?? null),
    saveSettingVerified: vi.fn(async (chatId,key,value) => { values.set(chatId+':'+key,value); return true; })
  };
});
vi.mock('../../lib/lightweight_store.js',()=>({default:mockStore}));
import { isGameAllowed, setGlobalGameLock, invalidateGameAccessCache } from '../../plugins/daylock.js';

describe('game access cache',()=>{
  beforeEach(()=>{mockStore.values.clear();vi.clearAllMocks();invalidateGameAccessCache();});
  it('reuses a short-lived per-group snapshot instead of reading lock settings for every guess',async()=>{
    await expect(isGameAllowed('group@g.us','hangman')).resolves.toMatchObject({ok:true});
    const reads=mockStore.getSettingOrThrow.mock.calls.length;
    await expect(isGameAllowed('group@g.us','hangman')).resolves.toMatchObject({ok:true});
    expect(reads).toBe(3);
    expect(mockStore.getSettingOrThrow).toHaveBeenCalledTimes(3);
  });
  it('invalidates cached access immediately when an admin changes the global lock',async()=>{
    await expect(isGameAllowed('group@g.us','hangman')).resolves.toMatchObject({ok:true});
    await setGlobalGameLock('group@g.us',true);
    await expect(isGameAllowed('group@g.us','hangman')).resolves.toMatchObject({ok:false,globalLock:true});
  });
});
