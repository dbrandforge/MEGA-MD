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
  it('advances Mafia after a complete tied day vote instead of leaving the room stuck', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'mafia',chatId:GROUP,status:'active',phase:'day',round:1,host:players[0],players,alive:[...players],roles:{[players[0]]:'mafia',[players[1]]:'detective',[players[2]]:'town',[players[3]]:'town'},votes:{},nightVotes:{}};
    state.values.set(GROUP+':partyGame_mafia',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const ballots=[[players[0],players[1]],[players[1],players[0]],[players[2],players[1]],[players[3],players[0]]];
    for(const [sender,target] of ballots){
      const message={key:{remoteJid:GROUP,participant:sender},message:{extendedTextMessage:{contextInfo:{mentionedJid:[target]}}}};
      await runPartyGame('mafia',sock,message,['vote'],{chatId:GROUP,senderId:sender,config:{prefix:'.'},channelInfo:{}});
    }
    const saved=state.values.get(GROUP+':partyGame_mafia');
    expect(saved.phase).toBe('night');
    expect(saved.round).toBe(2);
    expect(saved.votes).toEqual({});
  });

  it('settles an Impostor tie after every player has voted', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'impostor',chatId:GROUP,status:'active',phase:'vote',round:1,host:players[0],players,eliminated:[],impostor:players[0],secretWord:'ORCHARD',clues:players.map(player=>({player,text:'clue'})),votes:{}};
    state.values.set(GROUP+':partyGame_impostor',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const ballots=[[players[0],players[1]],[players[1],players[0]],[players[2],players[1]],[players[3],players[0]]];
    for(const [sender,target] of ballots){
      const message={key:{remoteJid:GROUP,participant:sender},message:{extendedTextMessage:{contextInfo:{mentionedJid:[target]}}}};
      await runPartyGame('impostor',sock,message,['vote'],{chatId:GROUP,senderId:sender,config:{prefix:'.'},channelInfo:{}});
    }
    const saved=state.values.get(GROUP+':partyGame_impostor');
    expect(saved.status).toBe('finished');
    expect(saved.result).toBe('impostor');
  });
  it('finishes the final Family Feud round and declares the higher-scoring team', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:5,maxRounds:5,usedQuestions:[0,1,2,3,4],host:players[0],players,teams:{red:[players[0],players[2]],blue:[players[1],players[3]]},turn:'red',question:{q:'Test question?',a:[['Alpha',10]]},revealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:40,blue:25}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const message={key:{remoteJid:GROUP,participant:players[0]},message:{conversation:'.familyfeud answer Alpha'}};
    await runPartyGame('familyfeud',sock,message,['answer','Alpha'],{chatId:GROUP,senderId:players[0],config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.status).toBe('finished');
    expect(saved.result).toBe('red');
  });

  it('opens Impostor voting only after every active player has submitted a clue', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'impostor',chatId:GROUP,status:'active',phase:'clues',round:1,host:players[0],players,eliminated:[],impostor:players[0],secretWord:'ORCHARD',clues:[],votes:{}};
    state.values.set(GROUP+':partyGame_impostor',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const early={key:{remoteJid:GROUP,participant:players[0]},message:{extendedTextMessage:{contextInfo:{mentionedJid:[players[1]]}}}};
    await runPartyGame('impostor',sock,early,['vote'],{chatId:GROUP,senderId:players[0],config:{prefix:'.'},channelInfo:{}});
    expect(state.values.get(GROUP+':partyGame_impostor').votes).toEqual({});
    for(const player of players){
      const message={key:{remoteJid:GROUP,participant:player},message:{conversation:'.impostor clue clue'}};
      await runPartyGame('impostor',sock,message,['clue','clue'],{chatId:GROUP,senderId:player,config:{prefix:'.'},channelInfo:{}});
    }
    expect(state.values.get(GROUP+':partyGame_impostor').phase).toBe('vote');
  });

  it('transfers Mafia host control when the current host is eliminated overnight', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'mafia',chatId:GROUP,status:'active',phase:'night',round:1,host:players[0],players,alive:[...players],roles:{[players[0]]:'town',[players[1]]:'mafia',[players[2]]:'town',[players[3]]:'town'},votes:{},nightVotes:{},nightTarget:players[0]};
    state.values.set(GROUP+':partyGame_mafia',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const message={key:{remoteJid:GROUP,participant:players[0]},message:{conversation:'.mafia day'}};
    await runPartyGame('mafia',sock,message,['day'],{chatId:GROUP,senderId:players[0],config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_mafia');
    expect(saved.phase).toBe('day');
    expect(saved.host).toBe(players[1]);
    expect(saved.alive).not.toContain(players[0]);
  });


});
