import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ values: new Map() }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingResult: vi.fn(async (chatId, key) => {
      const id = chatId + ':' + key;
      const value = state.values.get(id) ?? null;
      // Real game creation always writes activity timestamps. Add those to
      // hand-built non-regression fixtures; the explicit ABC123 fixture tests
      // the missing-timestamp legacy cleanup path.
      if (value && key.startsWith('partyGame_') && !value.createdAt && !value.updatedAt && value.id !== 'ABC123') {
        value.createdAt = Date.now();
        value.updatedAt = Date.now();
      }
      return { ok:true, found:state.values.has(id), value };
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
import { runPartyGame, restorePartyGameTimers, matchFamilyFeudAnswer } from '../../lib/partyGames.js';
import familyFeudSurveys from '../../data/familyFeudSurveys.js';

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

  it('expires legacy party-game rooms when both activity timestamps are missing', async () => {
    const stale = { id: 'ABC123', type: 'mafia', chatId: GROUP, status: 'active', players: [HOST] };
    state.values.set(GROUP + ':partyGame_mafia', stale);
    const sock = { sendMessage: vi.fn(async () => ({})) };
    const message = { key: { remoteJid: GROUP, participant: HOST }, message: { conversation: '.mafia status' } };

    await runPartyGame('mafia', sock, message, ['status'], {
      chatId: GROUP, senderId: HOST, config: { prefix: '.' }, channelInfo: {}
    });

    expect(state.values.get(GROUP + ':partyGame_mafia').status).toBe('finished');
    expect(sock.sendMessage.mock.calls.some(([, payload]) => payload.text?.includes('expired after 12 hours'))).toBe(true);
  });

  it('creates persistent lobbies for all five games with unique room IDs', async () => {
    const sock={sendMessage:vi.fn(async()=>({}))};
    const ids=[];
    for (const type of ['familyfeud','mafia','codenames','impostor','pictionary']) {
      const message={key:{remoteJid:GROUP,participant:HOST},message:{conversation:'.'+type+' start'}};
      await runPartyGame(type,sock,message,['start'],{chatId:GROUP,senderId:HOST,config:{prefix:'.'},channelInfo:{}});
      const saved=state.values.get(GROUP+':partyGame_'+type);
      if (type === 'familyfeud') {
        expect(saved).toMatchObject({type,status:'lobby',host:HOST,players:[],teams:{red:[],blue:[]},joinCode:saved.id});
      } else {
        expect(saved).toMatchObject({type,status:'lobby',host:HOST,players:[HOST]});
      }
      expect(saved.id).toMatch(/^[A-F0-9]{6}$/);
      ids.push(saved.id);
    }
    expect(new Set(ids).size).toBe(5);
    expect(sock.sendMessage).toHaveBeenCalledTimes(5);
  });
  it('ships a substantial Family Feud bank with ranked answers', () => {
    expect(familyFeudSurveys.length).toBeGreaterThanOrEqual(500);
    expect(new Set(familyFeudSurveys.map(item => item.q)).size).toBeGreaterThanOrEqual(500);
    expect(new Set(familyFeudSurveys.map(item => item.category)).size).toBeGreaterThanOrEqual(15);
    const categoryCounts = new Map();
    for (const survey of familyFeudSurveys) {
      categoryCounts.set(survey.category, (categoryCounts.get(survey.category) || 0) + 1);
      expect(survey.a).toHaveLength(5);
      expect(new Set(survey.a.map(([answer]) => answer.trim().toLowerCase())).size).toBe(5);
      expect(survey.a.every(([answer]) => answer.trim().length > 0)).toBe(true);
      expect(survey.a.reduce((sum, answer) => sum + answer[1], 0)).toBe(100);
      expect(survey.a.map(([, score]) => score)).toEqual([35, 25, 18, 12, 10]);
    }
    expect(categoryCounts.size).toBe(20);
    for (const count of categoryCounts.values()) expect(count).toBe(25);
  });

  it('requires every Family Feud player, including the host, to use the join code and choose a family', async () => {
    const sock={sendMessage:vi.fn(async()=>({}))};
    const createMessage={key:{remoteJid:GROUP,participant:HOST},message:{conversation:'.familyfeud start'}};
    await runPartyGame('familyfeud',sock,createMessage,['start'],{chatId:GROUP,senderId:HOST,config:{prefix:'.'},channelInfo:{}});
    let saved=state.values.get(GROUP+':partyGame_familyfeud');
    const code=saved.joinCode;
    expect(saved.players).toEqual([]);
    expect(saved.host).toBe(HOST);

    const join = async (player, team, suppliedCode=code) => {
      const message={key:{remoteJid:GROUP,participant:player},message:{conversation:'.familyfeud join'}};
      await runPartyGame('familyfeud',sock,message,['join',suppliedCode,team],{chatId:GROUP,senderId:player,config:{prefix:'.'},channelInfo:{}});
    };
    await join(HOST,'red','WRONG1');
    expect(state.values.get(GROUP+':partyGame_familyfeud').players).toEqual([]);
    await join(HOST,'red');
    await join('p2@s.whatsapp.net','red');
    await join('p3@s.whatsapp.net','blue');
    await join('p4@s.whatsapp.net','blue');
    saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.players).toEqual([HOST,'p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net']);
    expect(saved.teams).toEqual({red:[HOST,'p2@s.whatsapp.net'],blue:['p3@s.whatsapp.net','p4@s.whatsapp.net']});

    const beginMessage={key:{remoteJid:GROUP,participant:HOST},message:{conversation:'.familyfeud begin'}};
    await runPartyGame('familyfeud',sock,beginMessage,['begin'],{chatId:GROUP,senderId:HOST,config:{prefix:'.'},channelInfo:{}});
    saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.status).toBe('active');
    expect(saved.teams).toEqual({red:[HOST,'p2@s.whatsapp.net'],blue:['p3@s.whatsapp.net','p4@s.whatsapp.net']});
    expect(saved.maxRounds).toBe(10);
  });

  it('awards small bonus points for additional Family Feud answers without adding strikes', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:1,maxRounds:10,usedQuestions:[0],host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question:{q:'What might someone use to organise clothes?',a:[['Wardrobe',35],['Hanger',25],['Drawer',18],['Clothes rack',12],['Cupboard',10]],extraAnswers:['Garment bag','Storage box']},revealed:[],extraRevealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:0,blue:0}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const message={key:{remoteJid:GROUP,participant:red},message:{conversation:'.familyfeud answer garment bag'}};
    await runPartyGame('familyfeud',sock,message,['answer','garment','bag'],{chatId:GROUP,senderId:red,config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.extraRevealed).toContain('Garment bag');
    expect(saved.revealed).toEqual([]);
    expect(saved.teamScores.red).toBe(2);
    expect(saved.strikesByTeam.red).toBe(0);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('+2 bonus points');
  });

  it('hands the same question to the other family after three strikes and advances only when the 100-point board is complete', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const question=familyFeudSurveys[0];
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:1,maxRounds:10,usedQuestions:[0],host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question,revealed:[],extraRevealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:0,blue:0}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const wrong=async()=>runPartyGame('familyfeud',sock,{key:{remoteJid:GROUP,participant:red},message:{conversation:'.familyfeud answer impossible'}},['answer','impossible'],{chatId:GROUP,senderId:red,config:{prefix:'.'},channelInfo:{}});
    await wrong(); await wrong(); await wrong();
    let saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.turn).toBe('blue');
    expect(saved.round).toBe(1);
    expect(saved.question.q).toBe(question.q);
    for(const [answer] of question.a){
      await runPartyGame('familyfeud',sock,{key:{remoteJid:GROUP,participant:blue},message:{conversation:'.familyfeud answer '+answer}},['answer',answer],{chatId:GROUP,senderId:blue,config:{prefix:'.'},channelInfo:{}});
    }
    saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.round).toBe(2);
    expect(saved.turn).toBe('blue');
    expect(saved.teamScores.blue).toBe(100);
    expect(saved.question.q).not.toBe(question.q);
  });

  it('keeps the last family in control of the next question when both families strike out', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const question=familyFeudSurveys[0];
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:1,maxRounds:10,usedQuestions:[0],host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question,revealed:[],extraRevealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:0,blue:0}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const submit=async(sender)=>runPartyGame('familyfeud',sock,{key:{remoteJid:GROUP,participant:sender},message:{conversation:'.familyfeud answer impossible'}},['answer','impossible'],{chatId:GROUP,senderId:sender,config:{prefix:'.'},channelInfo:{}});
    await submit(red); await submit(red); await submit(red);
    await submit(blue); await submit(blue); await submit(blue);
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.round).toBe(2);
    expect(saved.turn).toBe('blue');
    expect(saved.strikesByTeam).toEqual({red:0,blue:0});
    expect(saved.question.q).not.toBe(question.q);
  });

  it('migrates an older Family Feud lobby without carrying automatic player assignments forward', async () => {
    state.values.set(GROUP+':partyGame_familyfeud',{type:'familyfeud',status:'lobby',id:'A1B2C3',host:HOST,players:[HOST,'old@s.whatsapp.net'],createdAt:Date.now(),updatedAt:Date.now()});
    const sock={sendMessage:vi.fn(async()=>({}))};
    const player='new@s.whatsapp.net';
    const message={key:{remoteJid:GROUP,participant:player},message:{conversation:'.familyfeud join A1B2C3 blue'}};
    await runPartyGame('familyfeud',sock,message,['join','A1B2C3','blue'],{chatId:GROUP,senderId:player,config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.joinCode).toBe('A1B2C3');
    expect(saved.players).toEqual([player]);
    expect(saved.teams).toEqual({red:[],blue:[player]});
  });

  it('rotates into the only unused Family Feud question instead of repeating an earlier survey', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const usedQuestions=Array.from({length:familyFeudSurveys.length-1},(_,index)=>index);
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:9,maxRounds:10,usedQuestions,host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question:familyFeudSurveys[0],revealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:0,blue:0}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    for (const [answer] of game.question.a) {
      const message={key:{remoteJid:GROUP,participant:red},message:{conversation:'.familyfeud answer '+answer}};
      await runPartyGame('familyfeud',sock,message,['answer',answer],{chatId:GROUP,senderId:red,config:{prefix:'.'},channelInfo:{}});
    }
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.round).toBe(10);
    expect(saved.question.q).toBe(familyFeudSurveys.at(-1).q);
    expect(saved.usedQuestions).toHaveLength(familyFeudSurveys.length);
    expect(new Set(saved.usedQuestions).size).toBe(familyFeudSurveys.length);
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

  it('uses ten questions per match, accepts Nigerian answer variants, ignores duplicate answers, and keeps control with the family that clears the board', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:1,maxRounds:10,usedQuestions:[0],host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question:{q:'What can someone use to organise clothes?',a:[['Wardrobe',35],['Hanger',25],['Drawer',18],['Clothes rack',12],['Cupboard',10]]},revealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:0,blue:0}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const answer=async value=>{
      const message={key:{remoteJid:GROUP,participant:red},message:{conversation:'.familyfeud answer '+value}};
      await runPartyGame('familyfeud',sock,message,['answer',value],{chatId:GROUP,senderId:red,config:{prefix:'.'},channelInfo:{}});
    };
    await answer('clothes hanger');
    let saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.revealed).toContain('Hanger');
    expect(saved.teamScores.red).toBe(25);
    await answer('hanger');
    saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.strikesByTeam.red).toBe(0);
    expect(saved.teamScores.red).toBe(25);
    await answer('wardrobe');
    await answer('drawer');
    await answer('clothes rail');
    await answer('cupboard');
    saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.round).toBe(2);
    expect(saved.maxRounds).toBe(10);
    expect(saved.turn).toBe('red');
    expect(saved.revealed).toEqual([]);
  });

  it('keeps wardrobe and hanger among the accepted answers for the clothes-organisation survey', () => {
    const survey=familyFeudSurveys.find(item=>item.q==='Around the home, what might a family use to organise clothes?');
    expect(survey).toBeTruthy();
    expect(survey.a.map(([answer])=>answer)).toEqual(expect.arrayContaining(['Wardrobe','Hanger','Clothes rack']));
  });


  it('migrates an already-running Family Feud game from the old 500-round limit to ten questions', async () => {
    const red='red@s.whatsapp.net';
    const blue='blue@s.whatsapp.net';
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:3,maxRounds:500,usedQuestions:[0,1,2],host:red,players:[red,blue],teams:{red:[red],blue:[blue]},turn:'red',question:{q:'A legacy question?',a:[['Wardrobe',35]]},revealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:50,blue:25}};
    state.values.set(GROUP+':partyGame_familyfeud',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const message={key:{remoteJid:GROUP,participant:red},message:{conversation:'.familyfeud board'}};
    await runPartyGame('familyfeud',sock,message,['board'],{chatId:GROUP,senderId:red,config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_familyfeud');
    expect(saved.round).toBe(3);
    expect(saved.maxRounds).toBe(10);
    expect(sock.sendMessage.mock.calls.at(-1)[1].text).toContain('ROUND 3/10');
  });

  it('finishes the final Family Feud round and declares the higher-scoring team', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'familyfeud',chatId:GROUP,status:'active',round:10,maxRounds:10,usedQuestions:[0,1,2,3,4,5,6,7,8,9],host:players[0],players,teams:{red:[players[0],players[2]],blue:[players[1],players[3]]},turn:'red',question:{q:'Test question?',a:[['Alpha',10]]},revealed:[],strikesByTeam:{red:0,blue:0},teamScores:{red:40,blue:25}};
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

  it('finishes Pictionary after two drawing turns per player and ranks combined scores', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net'];
    const game={type:'pictionary',chatId:GROUP,status:'active',phase:'guess',round:4,maxRounds:4,host:players[0],players,artist:players[0],artistIndex:1,word:'orchard',roundId:'ABC123',deadline:Date.now()+50000,scores:{[players[1]]:10},artistPoints:{[players[0]]:1}};
    state.values.set(GROUP+':partyGame_pictionary',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const message={key:{remoteJid:GROUP,participant:players[1]},message:{conversation:'.pictionary guess orchard'}};
    await runPartyGame('pictionary',sock,message,['guess','orchard'],{chatId:GROUP,senderId:players[1],config:{prefix:'.'},channelInfo:{}});
    const saved=state.values.get(GROUP+':partyGame_pictionary');
    expect(saved.status).toBe('finished');
    expect(saved.result).toBe('winner');
    expect(saved.winner).toBe(players[1]);
    expect(saved.finalScores[players[1]]).toBe(12);
  });

  it('announces the recovered Pictionary round result when its deadline elapsed during downtime', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net'];
    const game={type:'pictionary',chatId:GROUP,status:'active',phase:'drawing',round:2,maxRounds:2,host:players[0],players,artist:players[0],artistIndex:0,word:'rocket',roundId:'OLD123',deadline:Date.now()-1000,scores:{[players[1]]:3},artistPoints:{[players[0]]:2}};
    state.values.set(GROUP+':partyGame_pictionary',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    await restorePartyGameTimers(sock,[GROUP]);
    const saved=state.values.get(GROUP+':partyGame_pictionary');
    expect(saved.status).toBe('finished');
    expect(sock.sendMessage).toHaveBeenCalledTimes(2);
    expect(sock.sendMessage.mock.calls[0][1].text).toContain('round expired');
    expect(sock.sendMessage.mock.calls[1][1].text).toContain('PICTIONARY COMPLETE');
  });

  it('enforces Codenames spymaster and operative turns and awards the first team to clear its agents', async () => {
    const players=['p1@s.whatsapp.net','p2@s.whatsapp.net','p3@s.whatsapp.net','p4@s.whatsapp.net'];
    const game={type:'codenames',chatId:GROUP,status:'active',phase:'clue',turn:'red',host:players[0],players,teams:{red:[players[0],players[2]],blue:[players[1],players[3]]},spymasters:{red:players[0],blue:players[1]},remaining:{red:1,blue:1},clue:null,board:[{word:'apple',team:'red',revealed:false},{word:'orange',team:'blue',revealed:false},{word:'chair',team:'neutral',revealed:false},{word:'bomb',team:'assassin',revealed:false}]};
    state.values.set(GROUP+':partyGame_codenames',game);
    const sock={sendMessage:vi.fn(async()=>({}))};
    const clueMessage={key:{remoteJid:GROUP,participant:players[0]},message:{conversation:'.codenames clue fruit 1'}};
    await runPartyGame('codenames',sock,clueMessage,['clue','fruit','1'],{chatId:GROUP,senderId:players[0],config:{prefix:'.'},channelInfo:{}});
    expect(state.values.get(GROUP+':partyGame_codenames').phase).toBe('guess');
    const spymasterGuess={key:{remoteJid:GROUP,participant:players[0]},message:{conversation:'.codenames guess apple'}};
    await runPartyGame('codenames',sock,spymasterGuess,['guess','apple'],{chatId:GROUP,senderId:players[0],config:{prefix:'.'},channelInfo:{}});
    expect(state.values.get(GROUP+':partyGame_codenames').board[0].revealed).toBe(false);
    const operativeGuess={key:{remoteJid:GROUP,participant:players[2]},message:{conversation:'.codenames guess apple'}};
    await runPartyGame('codenames',sock,operativeGuess,['guess','apple'],{chatId:GROUP,senderId:players[2],config:{prefix:'.'},channelInfo:{}});
    const finished=state.values.get(GROUP+':partyGame_codenames');
    expect(finished.status).toBe('finished');
    expect(finished.result).toBe('red');
  });

  it('accepts Family Feud spelling variants, aliases and minor typos without ambiguous guesses', () => {
    const question = { a: [['Jewelry', 35], ['Watch', 25], ['Bag', 18], ['Shoes', 12], ['Belt', 10]] };
    expect(matchFamilyFeudAnswer(question, 'jewellry')).toMatchObject({ answer: 'Jewelry', points: 35, ranked: true });
    expect(matchFamilyFeudAnswer(question, 'JEWELRY!')).toMatchObject({ answer: 'Jewelry', points: 35, ranked: true });
    const aliasQuestion = { a: [['Mobile phone', 35], ['Radio', 25], ['Television', 18], ['Laptop', 12], ['Tablet', 10]] };
    expect(matchFamilyFeudAnswer(aliasQuestion, 'phone')).toMatchObject({ answer: 'Mobile phone', points: 35, ranked: true });
    const tvQuestion = { a: [['Television', 35], ['Radio', 25], ['Laptop', 18], ['Phone', 12], ['Tablet', 10]] };
    expect(matchFamilyFeudAnswer(tvQuestion, 'TV')).toMatchObject({ answer: 'Television', points: 35, ranked: true });
    const ambiguous = { a: [['Cat', 35], ['Car', 25], ['Bat', 18], ['Bag', 12], ['Hat', 10]] };
    expect(matchFamilyFeudAnswer(ambiguous, 'cap')).toBeNull();
  });


});
