import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockStore = vi.hoisted(() => {
  let game = null;
  return {
    getSettingOrThrow: vi.fn(async (_chatId,key) => key==='hangmanGame' ? game : null),
    saveSettingVerified: vi.fn(async (_chatId,key,value) => { if(key==='hangmanGame') game=value; return true; }),
    setGame(value) { game=value; },
    getGame() { return game; }
  };
});
vi.mock('../../lib/lightweight_store.js',()=>({default:mockStore}));
vi.mock('../../lib/featureGroups.js',()=>({isFeatureGroup:()=>true}));
vi.mock('../../plugins/daylock.js',()=>({isGameAllowed:vi.fn(async()=>({ok:true}))}));
vi.mock('../../lib/groupMentions.js',()=>({sendGroupAll:vi.fn(async()=>({}))}));
import { handleHangmanGuess } from '../../plugins/hangman.js';

const GROUP='120363000000000001@g.us';
const PLAYER='2348000000000@s.whatsapp.net';

describe('Hangman hot-state cache',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();
    mockStore.setGame({status:'active',word:'cat',guessed:[],wrong:[],wrongWordGuesses:0,wordGuesses:[],attemptedBy:{},questionNumber:1,roundWords:[{word:'cat'}],expiresAt:Date.now()+60000});
  });
  it('serves consecutive guesses from the in-memory round cache while persisting each accepted move',async()=>{
    const sock={sendMessage:vi.fn(async()=>({}))};
    await handleHangmanGuess(sock,GROUP,{key:{fromMe:false,remoteJid:GROUP}},PLAYER,'c');
    await handleHangmanGuess(sock,GROUP,{key:{fromMe:false,remoteJid:GROUP}},PLAYER,'a');
    expect(mockStore.getSettingOrThrow).toHaveBeenCalledTimes(1);
    expect(mockStore.saveSettingVerified).toHaveBeenCalledTimes(2);
    expect(mockStore.getGame().guessed).toEqual(['c','a']);
  });
});
