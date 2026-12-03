import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ values: new Map() }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingResult: vi.fn(async (chatId, key) => {
      const id = chatId + ':' + key;
      return { ok:true, found:state.values.has(id), value:state.values.get(id) ?? null };
    }),
    saveSettingVerified: vi.fn(async (chatId, key, value) => {
      state.values.set(chatId + ':' + key, value);
      return true;
    })
  }
}));
vi.mock('../../plugins/schedule.js', () => ({ trackGroup:vi.fn(async()=>true) }));
vi.mock('../../lib/gameIdentity.js', () => ({ resolveGameIdentity:vi.fn(async(_sock,_group,player)=>player) }));

import familyFeud from '../../plugins/familyfeud.js';
import mafia from '../../plugins/mafia.js';
import codenames from '../../plugins/codenames.js';
import impostor from '../../plugins/impostor.js';
import pictionary from '../../plugins/pictionary.js';
import { runPartyGame, restorePartyGameTimers } from '../../lib/partyGames.js';

const GROUP='120363000000000001@g.us';
const HOST='2348000000001@s.whatsapp.net';

describe('multiplayer party-game registration', () => {
  beforeEach(() => state.values.clear());

  it('registers all five requested games in the games category', () => {
    expect([familyFeud, mafia, codenames, impostor, pictionary].map(game => game.command)).toEqual([
      'familyfeud', 'mafia', 'codenames', 'impostor', 'pictionary'
    ]);
    for (const game of [familyFeud, mafia, codenames, impostor, pictionary]) {
      expect(game.category).toBe('games');
      expect(typeof game.handler).toBe('function');
    }
    expect(familyFeud.groupOnly).toBe(true);
    expect([mafia, codenames, impostor, pictionary].every(game => game.groupOnly === false)).toBe(true);
  });

  it('exposes the shared room handler and restart timer recovery', () => {
    expect(typeof runPartyGame).toBe('function');
    expect(typeof restorePartyGameTimers).toBe('function');
  });

  it('creates persistent lobbies for all five games with unique room IDs', async () => {
    const sock={sendMessage:vi.fn(async()=>({}))};
    const ids=[];
    for (const type of ['familyfeud','mafia','codenames','impostor','pictionary']) {
      const message={key:{remoteJid:GROUP,participant:HOST},message:{conversation:'.'+type+' start'}};
      await runPartyGame(type,sock,message,['start'],{chatId:GROUP,senderId:HOST,config:{prefix:'.'},channelInfo:{}});
      const saved=state.values.get(GROUP+':partyGame_'+type);
      expect(saved).toMatchObject({type,status:'lobby',host:HOST,players:[HOST]});
      expect(saved.id).toMatch(/^[A-F0-9]{6}$/);
      ids.push(saved.id);
    }
    expect(new Set(ids).size).toBe(5);
    expect(sock.sendMessage).toHaveBeenCalledTimes(5);
  });
});
