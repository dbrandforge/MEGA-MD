import { randomBytes } from 'node:crypto';
import store from './lightweight_store.js';
import { createOneShotTimerRegistry } from './oneShotTimerRegistry.js';
import { trackGroup } from '../plugins/schedule.js';
import { resolveGameIdentity } from './gameIdentity.js';
import surveys from '../data/familyFeudSurveys.js';

const timers = createOneShotTimerRegistry({ onError: (error, key) => console.error('[PARTY-GAMES] Timer failed for ' + key + ':', error.message) });
const queues = new Map();
const mention = id => '@' + String(id || '').split('@')[0].split(':')[0];
const pick = values => values[Math.floor(Math.random() * values.length)];
const id = () => randomBytes(3).toString('hex').toUpperCase();
const words = ['ORCHARD','SATELLITE','UMBRELLA','VOLCANO','COMPASS','CINEMA','BICYCLE','DIAMOND','LIBRARY','TIGER','MIRROR','ROCKET','ANCHOR','DESERT','GUITAR','CASTLE','THUNDER','POCKET','BRIDGE','COCONUT','ECLIPSE','MARKET','TURTLE','CAMERA','ISLAND','NEEDLE','CROWN','PILLOW','ENGINE','RIVER'];
const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().replace(/\s+/g,' ');
const FAMILY_FEUD_ROUNDS = 10;
const FAMILY_FEUD_ANSWER_ALIASES = new Map([
  ['wardrobe',['closet','clothes cupboard','cupboard for clothes','clothes cabinet']],
  ['hanger',['hangers','clothes hanger','coat hanger','dress hanger']],
  ['clothes rack',['clothes rail','hanging rail','hanging rack','garment rack']],
  ['refrigerator',['fridge']],
  ['phone',['mobile phone','cell phone','handset','cellphone']],
  ['mobile phone',['phone','cell phone','handset','cellphone']],
  ['pen',['biro','ballpoint pen']],
  ['notebook',['exercise book','writing book']],
  ['rubber',['eraser']],
  ['torch',['flashlight']],
  ['generator',['gen','generating set']],
  ['power bank',['powerbank','portable charger']],
  ['slippers',['flip flops','flip-flops']],
  ['tap',['faucet','water tap']],
  ['dustbin',['waste bin','trash can','rubbish bin']],
  ['jewelry',['jewellery']],
  ['soft drink',['soda','fizzy drink','pop']],
  ['sneakers',['trainers','tennis shoes']],
  ['television',['tv','tv set']],
  ['tv',['television']],
  ['car',['automobile','motor vehicle']],
  ['automobile',['car']],
  ['sofa',['couch']],
  ['couch',['sofa']],
  ['laptop',['notebook computer']],
  ['notebook computer',['laptop']]
].flatMap(([canonical, aliases]) => aliases.map(alias => [normalize(alias), normalize(canonical)])));

function editDistance(left, right) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[right.length];
}

function fuzzyAnswerCandidate(answer, candidates) {
  if (answer.length < 5) return null;
  const maxDistance = answer.length >= 10 ? 2 : 1;
  let bestDistance = maxDistance + 1;
  let best = null;
  let ambiguous = false;
  for (const candidate of candidates) {
    const normalized = normalize(candidate.value);
    if (normalized.length < 5 || Math.abs(normalized.length - answer.length) > maxDistance) continue;
    const distance = editDistance(answer, normalized);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
      ambiguous = false;
    } else if (distance === bestDistance && distance <= maxDistance) {
      ambiguous = true;
    }
  }
  return best && !ambiguous && bestDistance <= maxDistance ? best : null;
}

export function matchFamilyFeudAnswer(question, submittedAnswer) {
  const answer = normalize(submittedAnswer);
  if (!answer || !Array.isArray(question?.a)) return null;
  const ranked = question.a.map(([value, points]) => ({ value, points, ranked: true }));
  const extras = (question.extraAnswers || []).map(value => ({ value, points: 2, ranked: false }));
  const candidates = [...ranked, ...extras];

  const exact = candidates.find(candidate => normalize(candidate.value) === answer);
  if (exact) return { answer: exact.value, points: exact.points, ranked: exact.ranked };

  const canonical = FAMILY_FEUD_ANSWER_ALIASES.get(answer);
  if (canonical) {
    const aliasMatch = candidates.find(candidate => normalize(candidate.value) === canonical);
    if (aliasMatch) return { answer: aliasMatch.value, points: aliasMatch.points, ranked: aliasMatch.ranked };
  }

  // Tolerate minor spelling mistakes (e.g. "jewellry" for "jewelry"),
  // but reject ambiguous near-matches and short-word guesses.
  const fuzzy = fuzzyAnswerCandidate(answer, candidates);
  return fuzzy ? { answer: fuzzy.value, points: fuzzy.points, ranked: fuzzy.ranked } : null;
}
const roster = game => game.players.filter(player => !game.eliminated?.includes(player));
const stateKey = type => 'partyGame_' + type;

async function withQueue(key, operation) {
  const previous = queues.get(key) || Promise.resolve();
  const current = previous.then(operation, operation);
  const tail = current.then(() => undefined, () => undefined);
  queues.set(key, tail);
  try { return await current; } finally { if (queues.get(key) === tail) queues.delete(key); }
}
async function load(chatId, type) {
  const result = await store.getSettingResult(chatId, stateKey(type));
  if (!result?.ok) throw new Error('Game state could not be read.');
  return result.found ? result.value : null;
}
async function save(chatId, type, state) {
  if (!await store.saveSettingVerified(chatId, stateKey(type), state)) throw new Error('Game state could not be saved.');
}
function mentions(message) {
  return message?.message?.extendedTextMessage?.contextInfo?.mentionedJid
    || message?.message?.imageMessage?.contextInfo?.mentionedJid || [];
}
function createLobby(type, host) {
  return { id: id(), type, status:'lobby', host, players:[host], createdAt:Date.now(), updatedAt:Date.now() };
}
async function dm(sock, player, text) {
  try { await sock.sendMessage(player, { text }); return true; }
  catch (error) { console.warn('[PARTY-GAMES] Private instruction delivery failed:', error.message); return false; }
}
function isHost(game, player) { return game?.host === player; }
function isPlayer(game, player) { return game?.players?.includes(player); }
function end(game, result) { game.status='finished'; game.result=result; game.endedAt=Date.now(); timers.cancel(game.type + ':' + game.chatId); }
function advanceFamilyFeudRound(game, nextTurn = game.turn) {
  if (game.round >= game.maxRounds) {
    const red=Number(game.teamScores.red)||0, blue=Number(game.teamScores.blue)||0;
    end(game,red===blue?'tie':red>blue?'red':'blue');
    return false;
  }
  game.round++;
  const used = new Set(Array.isArray(game.usedQuestions) ? game.usedQuestions : []);
  const available = surveys.map((question,index)=>({question,index})).filter(item=>!used.has(item.index));
  // Never recycle a survey in the same game. If persisted state is inconsistent,
  // finish safely rather than silently repeating a question.
  if (!available.length) {
    const red=Number(game.teamScores.red)||0, blue=Number(game.teamScores.blue)||0;
    end(game,red===blue?'tie':red>blue?'red':'blue');
    return false;
  }
  const next=pick(available);
  game.question=next.question;
  game.usedQuestions=[...used,next.index];
  game.revealed=[];
  game.extraRevealed=[];
  game.strikesByTeam={red:0,blue:0};
  game.strikes=0;
  game.turn=nextTurn;
  return true;
}

async function startMafia(sock, chatId, game) {
  if (game.players.length < 5 || game.players.length > 15) return { text:'Mafia needs 5–15 players before the host can begin.' };
  const shuffled = [...game.players].sort(() => Math.random() - 0.5);
  const mafiaCount = game.players.length >= 10 ? 2 : 1;
  game.roles = {};
  shuffled.forEach((player,index) => { game.roles[player] = index < mafiaCount ? 'mafia' : (index === mafiaCount ? 'detective' : 'town'); });
  game.alive = [...game.players];
  game.votes = {};
  game.phase = 'night';
  game.status = 'active';
  game.round = 1;
  for (const player of game.players) await dm(sock, player, '🕵️ *MAFIA — YOUR SECRET ROLE*\n\nYour role: *' + game.roles[player].toUpperCase() + '*\nKeep it secret. Check the group with *.mafia status*. For private night actions, DM: *.mafia kill @player ' + chatId + '* or *.mafia inspect @player ' + chatId + '*.');
  return { text:'🌙 *MAFIA BEGINS — NIGHT 1*\nSecret roles have been sent privately. Mafia, privately DM *.mafia kill @player ' + chatId + '*. Detective, privately DM *.mafia inspect @player ' + chatId + '*. Everyone else, stay quiet until morning.' };
}
function mafiaWin(game) {
  const alive = game.alive;
  const mafia = alive.filter(player => game.roles[player] === 'mafia').length;
  const town = alive.length - mafia;
  if (!mafia) return 'town';
  if (mafia >= town) return 'mafia';
  return null;
}
function startCodenames(game) {
  if (game.players.length < 4) return 'Codenames needs at least four players.';
  const red = game.teams.red || [];
  const blue = game.teams.blue || [];
  if (red.length < 2 || blue.length < 2) return 'Both teams need at least two players. Join with *.codenames join red* or *.codenames join blue*.';
  const board = [...words].sort(() => Math.random() - 0.5).slice(0,25);
  const key = Array(25).fill('neutral');
  const redCount = 9, blueCount = 8;
  const positions = [...Array(25).keys()].sort(() => Math.random() - 0.5);
  positions.slice(0,redCount).forEach(index => key[index]='red');
  positions.slice(redCount,redCount+blueCount).forEach(index => key[index]='blue');
  key[positions[redCount+blueCount]]='assassin';
  game.board = board.map((word,index)=>({word, team:key[index], revealed:false}));
  game.spymasters = { red:red[0], blue:blue[0] };
  game.turn='red'; game.status='active'; game.phase='clue'; game.clue=null;
  game.remaining={ red:redCount, blue:blueCount };
  return null;
}
async function beginImpostor(sock, game) {
  if (game.players.length < 4 || game.players.length > 12) return 'Impostor needs 4–12 players.';
  const impostor = pick(game.players);
  const word = pick(words);
  game.impostor = impostor; game.secretWord = word; game.clues = []; game.votes = {};
  game.phase='clues'; game.status='active'; game.round=1;
  for (const player of game.players) {
    const instruction = player === impostor
      ? 'You are the *IMPOSTOR*. You do not know the secret word. Blend in, listen to clues and avoid being discovered. Category hint: *Everyday things*.'
      : 'Your secret word is *' + word + '*. Give a subtle clue without saying the word itself.';
    await dm(sock, player, '🎭 *IMPOSTOR — SECRET ASSIGNMENT*\n\n' + instruction);
  }
  return null;
}
async function nextPictionaryRound(sock, chatId, game) {
  if (game.players.length < 2) { end(game,'not-enough-players'); return 'Pictionary ended because fewer than two players remain.'; }
  game.maxRounds = Number(game.maxRounds) || game.players.length * 2;
  if (Number(game.round || 0) >= game.maxRounds) {
    const finalScores = Object.fromEntries(game.players.map(player => [player, (game.scores?.[player] || 0) + (game.artistPoints?.[player] || 0)]));
    const high = Math.max(0, ...Object.values(finalScores));
    const winners = game.players.filter(player => finalScores[player] === high);
    game.finalScores = finalScores;
    game.winner = winners.length === 1 ? winners[0] : null;
    end(game,game.winner ? 'winner' : 'tie');
    return '🏁 *PICTIONARY COMPLETE*\n' + game.players.map(player => mention(player) + ': *' + finalScores[player] + '*').join('\n') + '\n' + (game.winner ? mention(game.winner) + ' wins!' : 'The game ends in a tie.');
  }
  game.round = (game.round || 0) + 1;
  game.artistIndex = (game.artistIndex || -1) + 1;
  if (game.artistIndex >= game.players.length) game.artistIndex = 0;
  game.artist = game.players[game.artistIndex];
  game.word = pick(words).toLowerCase();
  game.roundId = id();
  game.deadline = Date.now() + 90000;
  game.phase = 'drawing'; game.status='active';
  await dm(sock, game.artist, '🎨 *PICTIONARY — YOUR WORD*\n\nDraw: *' + game.word + '*\nYou have 90 seconds. Send your drawing image to the group with caption *.pictionary draw*. Do not type the answer.');
  timers.schedule('pictionary:' + chatId, game.deadline, async () => {
    const activeSocket = global.__forgeSock || sock;
    const latest = await load(chatId,'pictionary');
    if (!latest || latest.status !== 'active' || latest.roundId !== game.roundId) return;
    latest.phase='expired'; latest.updatedAt=Date.now();
    await save(chatId,'pictionary',latest);
    await activeSocket.sendMessage(chatId,{text:'⌛ Pictionary round expired. The word was *' + latest.word + '*.'});
    const nextNotice=await nextPictionaryRound(activeSocket,chatId,latest);
    latest.updatedAt=Date.now();
    await save(chatId,'pictionary',latest);
    await activeSocket.sendMessage(chatId,{text:nextNotice});
  });
  return '🎨 *PICTIONARY — ROUND ' + game.round + '*\n' + mention(game.artist) + ' is drawing. Everyone else: guess with *.pictionary guess <word>*. You have 90 seconds.';
}

async function handleMafiaPrivateAction(sock, dmChatId, sender, args, message) {
  const groupId = args.find(value => String(value).endsWith('@g.us'));
  if (!groupId) return sock.sendMessage(dmChatId,{text:'Use *.mafia kill @player GROUP_ID* or *.mafia inspect @player GROUP_ID* in this private chat. Get GROUP_ID from the game status.'});
  return withQueue(groupId + ':mafia', async () => {
    const playerId = await resolveGameIdentity(sock,groupId,sender) || sender;
    const game = await load(groupId,'mafia');
    if (!game || game.status !== 'active' || game.phase !== 'night') {
      return sock.sendMessage(dmChatId,{text:'There is no active Mafia night phase for that group.'});
    }
    const rawTarget = mentions(message)[0] || args.find(value => String(value).includes('@s.whatsapp.net') || String(value).includes('@lid'));
    const target = rawTarget ? (await resolveGameIdentity(sock,groupId,rawTarget) || rawTarget) : null;
    if (!target || !game.alive.includes(playerId) || !game.alive.includes(target) || target === playerId) {
      return sock.sendMessage(dmChatId,{text:'Choose one living player other than yourself.'});
    }
    const action = String(args[0] || '').toLowerCase();
    if (action === 'kill') {
      if (game.roles[playerId] !== 'mafia' || game.roles[target] === 'mafia') {
        return sock.sendMessage(dmChatId,{text:'Only living mafia players can vote to eliminate a non-mafia target.'});
      }
      game.nightVotes = game.nightVotes || {};
      game.nightVotes[playerId] = target;
      const mafia = game.alive.filter(player => game.roles[player] === 'mafia');
      const counts = {};
      Object.values(game.nightVotes).forEach(player => { counts[player] = (counts[player] || 0) + 1; });
      const selected = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
      game.nightTarget = selected && selected[1] > mafia.length / 2 ? selected[0] : null;
      await save(groupId,'mafia',game);
      return sock.sendMessage(dmChatId,{text:'🌑 Your private night vote has been recorded.' + (game.nightTarget ? ' The mafia has reached a majority.' : ' Waiting for the other mafia vote.')});
    }
    if (action === 'inspect') {
      if (game.roles[playerId] !== 'detective') return sock.sendMessage(dmChatId,{text:'Only the detective can inspect a player.'});
      if (game.lastInspection?.player === playerId && game.lastInspection?.round === game.round) return sock.sendMessage(dmChatId,{text:'You have already used your inspection this night.'});
      game.lastInspection = { player:playerId, target, result:game.roles[target], round:game.round, at:Date.now() };
      await save(groupId,'mafia',game);
      return sock.sendMessage(dmChatId,{text:'🔎 Detective report: ' + mention(target) + ' is *' + game.roles[target].toUpperCase() + '*.'});
    }
    return sock.sendMessage(dmChatId,{text:'Use *.mafia kill @player GROUP_ID* or *.mafia inspect @player GROUP_ID*.'});
  });
}

async function handlePrivateGameInfo(type, sock, dmChatId, sender, args) {
  const groupId = args.find(value => String(value).endsWith('@g.us'));
  if (!groupId) return sock.sendMessage(dmChatId,{text:'Include the group ID from the game status, e.g. *.'+type+' role GROUP_ID*.'});
  const playerId = await resolveGameIdentity(sock,groupId,sender) || sender;
  const game = await load(groupId,type);
  if (!game || game.status !== 'active') return sock.sendMessage(dmChatId,{text:'There is no active '+type+' game for that group.'});
  if (type === 'mafia' && args[0] === 'role') {
    if (!game.roles?.[playerId]) return sock.sendMessage(dmChatId,{text:'You are not registered in this Mafia game.'});
    return sock.sendMessage(dmChatId,{text:'🕵️ Your secret Mafia role is *'+game.roles[playerId].toUpperCase()+'*. Keep it private.'});
  }
  if (type === 'impostor' && args[0] === 'role') {
    if (!game.players.includes(playerId)) return sock.sendMessage(dmChatId,{text:'You are not registered in this Impostor game.'});
    const text = playerId === game.impostor
      ? '🎭 You are the *IMPOSTOR*. You do not know the secret word. Category hint: *Everyday things*.'
      : '🎭 Your secret word is *'+game.secretWord+'*. Do not reveal it directly.';
    return sock.sendMessage(dmChatId,{text});
  }
  if (type === 'codenames' && args[0] === 'key') {
    const team = Object.keys(game.spymasters || {}).find(key => game.spymasters[key] === playerId);
    if (!team) return sock.sendMessage(dmChatId,{text:'Only a registered spymaster can retrieve a team key.'});
    return sock.sendMessage(dmChatId,{text:(team==='red'?'🔴 RED':'🔵 BLUE')+' SPYMASTER KEY\n'+game.board.map((item,index)=>(index+1)+'. '+item.word+' — '+item.team).join('\n')});
  }
  if (type === 'pictionary' && args[0] === 'word') {
    if (game.artist !== playerId) return sock.sendMessage(dmChatId,{text:'Only the current artist can retrieve this round’s word.'});
    return sock.sendMessage(dmChatId,{text:'🎨 Your current Pictionary word is *'+game.word+'*.'});
  }
  return sock.sendMessage(dmChatId,{text:'This private game action is not available.'});
}

async function removeGamePlayer(sock, chatId, game, player) {
  const oldIndex = game.players.indexOf(player);
  const hostWasRemoved = game.host === player;
  game.players = game.players.filter(value => value !== player);
  game.eliminated = [...new Set([...(game.eliminated || []), player])];
  if (game.host === player) game.host = game.players[0] || null;
  if (game.teams) {
    for (const team of Object.keys(game.teams)) game.teams[team] = game.teams[team].filter(value => value !== player);
  }
  if (game.status === 'lobby') {
    if (!game.players.length) end(game,'empty-lobby');
    return 'Player removed from the lobby.';
  }
  if (game.type === 'mafia') {
    game.alive = (game.alive || []).filter(value => value !== player);
    if (hostWasRemoved) game.host = game.alive[0] || null;
    delete game.votes?.[player];
    delete game.nightVotes?.[player];
    for (const [voter,target] of Object.entries(game.votes || {})) if (target === player) delete game.votes[voter];
    for (const [voter,target] of Object.entries(game.nightVotes || {})) if (target === player) delete game.nightVotes[voter];
    if (game.nightTarget === player) game.nightTarget = null;
    const winner = mafiaWin(game);
    if (winner) end(game,winner);
    return winner ? winner.toUpperCase() + ' wins after the player left.' : 'Player left the Mafia game.';
  }
  if (game.type === 'impostor') {
    delete game.votes?.[player];
    for (const [voter,target] of Object.entries(game.votes || {})) if (target === player) delete game.votes[voter];
    game.clues = (game.clues || []).filter(item => item.player !== player);
    if (game.phase === 'clues' && game.clues.length >= roster(game).length) game.phase = 'vote';
    if (player === game.impostor) end(game,'players');
    else if (game.players.length < 4) end(game,'not-enough-players');
    return game.status === 'finished' ? 'Impostor game ended: ' + game.result + '.' : 'Player left the Impostor game.';
  }
  if (game.type === 'codenames') {
    const team = ['red','blue'].find(value => game.teams[value].includes(player) || game.spymasters[value] === player);
    if (team && game.spymasters[team] === player) game.spymasters[team] = game.teams[team][0] || null;
    if (game.teams.red.length < 2) end(game,'blue');
    else if (game.teams.blue.length < 2) end(game,'red');
    return game.status === 'finished' ? game.result.toUpperCase() + ' wins; the opposing team lost its required roster.' : 'Player left Codenames.';
  }
  if (game.type === 'familyfeud') {
    if (!game.teams.red.length && !game.teams.blue.length) end(game,'no-contest');
    else if (!game.teams.red.length || !game.teams.blue.length) end(game,game.teams.red.length ? 'red' : 'blue');
    return game.status === 'finished' ? game.result.toUpperCase() + ' wins by forfeit.' : 'Player left Family Feud.';
  }
  if (game.type === 'pictionary') {
    if (game.players.length < 2) { end(game,'not-enough-players'); return 'Pictionary ended because fewer than two players remain.'; }
    if (player === game.artist) {
      game.artistIndex = oldIndex - 1;
      return await nextPictionaryRound(sock,chatId,game);
    }
    if (oldIndex < Number(game.artistIndex || 0)) game.artistIndex--;
    return 'Player left Pictionary.';
  }
  return 'Player removed.';
}

export async function runPartyGame(type, sock, message, args, context) {
  const chatId = context.chatId || message.key.remoteJid;
  let sender = context.senderId || message.key.participant || chatId;
  const action = String(args?.[0] || 'help').toLowerCase();
  const prefix = context.config?.prefix || '.';
  const isGroup = String(chatId).endsWith('@g.us');
  if (!isGroup) {
    if (type === 'mafia' && ['kill','inspect'].includes(action)) return handleMafiaPrivateAction(sock,chatId,sender,args,message);
    if ((type === 'mafia' && action === 'role') || (type === 'impostor' && action === 'role') || (type === 'codenames' && action === 'key') || (type === 'pictionary' && action === 'word')) return handlePrivateGameInfo(type,sock,chatId,sender,args);
    return sock.sendMessage(chatId,{text:'Create and play this multiplayer game in a group. Mafia night actions are the exception: use the private DM command with the group ID.'});
  }
  sender = await resolveGameIdentity(sock,chatId,sender) || sender;
  return withQueue(chatId + ':' + type, async () => {
    let game = await load(chatId,type);
    const send = text => sock.sendMessage(chatId,{text,...(context.channelInfo || {})},message ? {quoted:message} : {});
    const mentionsList = mentions(message);
    if (action === 'help' || action === 'rules') return send(helpText(type,prefix));
    if (action === 'start' || action === 'create') {
      await trackGroup(chatId);
      if (game && ['lobby','active'].includes(game.status)) return send('A ' + type + ' game is already ' + game.status + '. Use *.' + type + ' status* or *.' + type + ' end*.');
      game = createLobby(type,sender); game.chatId=chatId;
      if (type === 'familyfeud') {
        game.players = [];
        game.teams = { red:[], blue:[] };
        game.joinCode = game.id;
      }
      if (type === 'codenames') game.teams={red:[sender],blue:[]};
      await save(chatId,type,game);
      if (type === 'familyfeud') {
        return send('👨‍👩‍👧‍👦 *FAMILY FEUD LOBBY CREATED*\nHost: ' + mention(sender) + '\nJoin code: *' + game.joinCode + '*\nEveryone, including the host, must join using *.' + type + ' join ' + game.joinCode + ' red* or *.' + type + ' join ' + game.joinCode + ' blue*. Choose your own family.');
      }
      return send('🎮 *' + type.toUpperCase() + ' LOBBY ' + game.id + '*\n' + mention(sender) + ' created the room. Others: *.' + type + ' join*.' );
    }
    if (!game) return send('No ' + type + ' room exists. Create one with *.' + type + ' start*.');
    // Migrate pre-code Family Feud lobbies so nobody inherits an automatic team.
    if (type === 'familyfeud' && game.status === 'lobby' && (!game.joinCode || !game.teams?.red || !game.teams?.blue)) {
      game.joinCode = game.joinCode || game.id;
      game.players = [];
      game.teams = { red:[], blue:[] };
    }
    const lastActivityAt = Number(game.updatedAt || game.createdAt);
    if (['lobby','active'].includes(game.status) && (!Number.isFinite(lastActivityAt) || lastActivityAt <= 0 || lastActivityAt > Date.now() || Date.now() - lastActivityAt > 12 * 60 * 60 * 1000)) {
      end(game,'inactive-timeout'); await save(chatId,type,game);
      return send('⌛ This ' + type + ' room expired after 12 hours without activity. Start a new room when ready.');
    }
    if (type === 'familyfeud' && game.status === 'active' && Number(game.maxRounds) !== FAMILY_FEUD_ROUNDS) {
      // Migrate active matches created when the bank size was incorrectly used as the match length.
      game.maxRounds = FAMILY_FEUD_ROUNDS;
    }
    game.updatedAt=Date.now();
    if (action === 'join') {
      if (game.status !== 'lobby') return send('This lobby has already started.');
      if (type === 'familyfeud') {
        const suppliedCode = String(args[1] || '').trim().toUpperCase();
        const team = String(args[2] || '').trim().toLowerCase();
        if (suppliedCode !== String(game.joinCode || game.id).toUpperCase()) return send('That join code is missing or incorrect. Use the code shown in the Family Feud lobby message.');
        if (!['red','blue'].includes(team)) return send('Choose your family: *.' + type + ' join ' + game.joinCode + ' red* or *.' + type + ' join ' + game.joinCode + ' blue*.');
        if (isPlayer(game,sender)) return send('You are already in this lobby. Your family is ' + (game.teams.red.includes(sender) ? 'RED' : 'BLUE') + '.');
        if (game.players.length >= 20) return send('This game lobby is full.');
        game.players.push(sender);
        game.teams[team].push(sender);
        await save(chatId,type,game);
        return send('✅ ' + mention(sender) + ' joined the *' + team.toUpperCase() + ' FAMILY*. Players: ' + game.players.length + '\n🔴 Red: ' + game.teams.red.length + ' · 🔵 Blue: ' + game.teams.blue.length);
      }
      if (isPlayer(game,sender)) return send('You are already in this lobby.');
      if (game.players.length >= (type === 'mafia' || type === 'impostor' ? 15 : 20)) return send('This game lobby is full.');
      game.players.push(sender);
      if (type === 'codenames') {
        const team = String(args[1] || '').toLowerCase();
        if (!['red','blue'].includes(team)) { game.players.pop(); return send('Choose a team: *.codenames join red* or *.codenames join blue*.'); }
        game.teams[team].push(sender);
      }
      await save(chatId,type,game);
      return send('✅ ' + mention(sender) + ' joined ' + type + '. Players: ' + game.players.length);
    }
    if (action === 'leave' || action === 'remove') {
      if (action === 'remove' && !isHost(game,sender)) return send('Only the host can remove another player.');
      const rawTarget = action === 'leave' ? sender : mentionsList[0];
      const target = rawTarget ? (await resolveGameIdentity(sock,chatId,rawTarget) || rawTarget) : null;
      if (game.status === 'finished') return send('This game has already ended.');
      if (!target || !game.players.includes(target)) return send(action === 'leave' ? 'You are not in this game.' : 'Mention a player in this game to remove.');
      const resultText = await removeGamePlayer(sock,chatId,game,target);
      game.updatedAt=Date.now();
      await save(chatId,type,game);
      return send('👋 ' + mention(target) + ' — ' + resultText);
    }
    if (action === 'status' || action === 'players') {
      const rosterText = type === 'familyfeud'
        ? '🔴 *RED FAMILY*\n' + (game.teams?.red || []).map((player,index)=>(index+1)+'. '+mention(player)).join('\n') + '\n\n🔵 *BLUE FAMILY*\n' + (game.teams?.blue || []).map((player,index)=>(index+1)+'. '+mention(player)).join('\n')
        : game.players.map((player,index)=>(index+1)+'. '+mention(player)+(game.eliminated?.includes(player)?' (out)':'')).join('\n');
      const phase=game.phase ? '\nPhase: *'+game.phase+'*' : '';
      const hostLine = type === 'familyfeud' ? '\nHost: ' + mention(game.host) + (game.status === 'lobby' ? '\nJoin code: *' + game.joinCode + '*' : '') : '';
      return send('*'+type.toUpperCase()+' · '+game.id+'*\nStatus: *'+game.status+'*'+phase+hostLine+'\n\n'+rosterText);
    }
    if (action === 'end' || action === 'cancel') {
      if (!isHost(game,sender) && !context.isCreatorOrBot) return send('Only the game host can end this room.');
      end(game,'host-ended'); await save(chatId,type,game);
      return send('🛑 ' + type + ' has been ended by the host.');
    }
    if (action === 'begin' || action === 'startgame') {
      if (!isHost(game,sender)) return send('Only the host can start the game.');
      if (game.status !== 'lobby') return send('This game has already started.');
      if (type === 'familyfeud' && !isPlayer(game,sender)) return send('The host must also join the lobby with the join code and choose RED or BLUE before starting.');
      let notice;
      if (type === 'mafia') { const result=await startMafia(sock,chatId,game); notice=result.text; }
      else if (type === 'codenames') { notice=startCodenames(game); if (!notice) {
        await dm(sock,game.spymasters.red,'🔴 *RED SPYMASTER KEY*\n'+game.board.map((item,i)=>(i+1)+'. '+item.word+' — '+item.team).join('\n'));
        await dm(sock,game.spymasters.blue,'🔵 *BLUE SPYMASTER KEY*\n'+game.board.map((item,i)=>(i+1)+'. '+item.word+' — '+item.team).join('\n'));
      }}
      else if (type === 'impostor') notice=await beginImpostor(sock,game);
      else if (type === 'familyfeud') {
        if (game.players.length < 4) notice='Family Feud needs at least four players.';
        else if (game.teams.red.length < 2 || game.teams.blue.length < 2) notice='Each family needs at least two players. Ask players to join with the code and choose RED or BLUE.';
        else {
          const firstIndex=Math.floor(Math.random()*surveys.length);
          game.question=surveys[firstIndex]; game.usedQuestions=[firstIndex]; game.round=1; game.maxRounds=FAMILY_FEUD_ROUNDS;
          game.teamScores={red:0,blue:0};
          game.revealed=[]; game.extraRevealed=[]; game.strikes=0; game.strikesByTeam={red:0,blue:0}; game.turn='red'; game.status='active';
        }
      }
      else if (type === 'pictionary') { notice=await nextPictionaryRound(sock,chatId,game); }
      if (notice && game.status === 'lobby') return send(notice);
      await save(chatId,type,game);
      return send(notice || startText(type,game));
    }
    if (game.status !== 'active') return send('The game is not active yet. The host must use *.'+type+' begin* when enough players have joined.');
    if (type === 'familyfeud') {
      if (action === 'answer') {
        if (!game.teams?.[game.turn]?.includes(sender)) return send('It is the ' + game.turn.toUpperCase() + ' team’s turn to answer.');
        const answer=normalize(args.slice(1).join(' '));
        if (!answer) return send('Give an answer: *.familyfeud answer <answer>*.');
        const match=matchFamilyFeudAnswer(game.question, answer);
        if (match && match.ranked && game.revealed.includes(match.answer)) {
          return send('ℹ️ *'+match.answer+'* has already been revealed. No strike or points deducted — try another answer.');
        }
        if (match && !match.ranked) {
          game.extraRevealed = game.extraRevealed || [];
          if (game.extraRevealed.includes(match.answer)) {
            return send('ℹ️ *'+match.answer+'* has already been accepted as a valid extra answer. No strike or points deducted.');
          }
          game.extraRevealed.push(match.answer);
          game.teamScores[game.turn] += match.points;
          await save(chatId,type,game);
          return send('✅ *'+match.answer+'* is a valid additional answer — +'+match.points+' bonus points. It does not count as one of the five ranked answers. Keep finding the top answers to complete the board.');
        }
        if (!match) {
          const team=game.turn;
          game.strikesByTeam[team]=(game.strikesByTeam[team]||0)+1;
          game.strikes=game.strikesByTeam[team];
          if (game.strikesByTeam[team]>=3) {
            const other=team==='red'?'blue':'red';
            if (game.strikesByTeam[other]>=3) {
              const continued=advanceFamilyFeudRound(game, team);
              await save(chatId,type,game);
              return continued
                ? send('❌ Both families struck out. Next round: *'+game.round+'/'+game.maxRounds+'*. '+game.question.q+'\nRed *'+game.teamScores.red+'* · Blue *'+game.teamScores.blue+'*. '+game.turn.toUpperCase()+' starts.')
                : send('🏁 *FAMILY FEUD COMPLETE*\nRed: *'+game.teamScores.red+'* · Blue: *'+game.teamScores.blue+'*\n'+(game.result==='tie'?'It is a tie.':game.result.toUpperCase()+' family wins!'));
            }
            game.turn=other;
            game.strikes=game.strikesByTeam[other]||0;
          }
          await save(chatId,type,game);
          return send('❌ Strike '+game.strikesByTeam[team]+'/3 for '+team.toUpperCase()+'. Not on the ranked board. Control: *'+game.turn.toUpperCase()+'*.');
        }
        game.revealed.push(match.answer); game.teamScores[game.turn]+=match.points;
        if (game.revealed.length===game.question.a.length) {
          const continued=advanceFamilyFeudRound(game, game.turn);
          await save(chatId,type,game);
          return continued
            ? send('✅ *'+match.answer+'* — +'+match.points+' points.\nAll five ranked answers found. Round '+(game.round-1)+' complete. Scores: Red *'+game.teamScores.red+'* · Blue *'+game.teamScores.blue+'*.\nNext: '+game.question.q+'\n'+game.turn.toUpperCase()+' family keeps control.')
            : send('🏁 *FAMILY FEUD COMPLETE*\nRed: *'+game.teamScores.red+'* · Blue: *'+game.teamScores.blue+'*\n'+(game.result==='tie'?'It is a tie.':game.result.toUpperCase()+' family wins!'));
        }
        await save(chatId,type,game);
        return send('✅ *'+match.answer+'* — +'+match.points+' points.\nRound '+game.round+'/'+game.maxRounds+' · Scores: Red *'+game.teamScores.red+'* · Blue *'+game.teamScores.blue+'*. Control: *'+game.turn.toUpperCase()+'*.');
      }
      if (action === 'board') return send('❓ *ROUND '+game.round+'/'+game.maxRounds+' — '+game.question.q+'*\nRevealed: '+(game.revealed.join(', ')||'none')+'\nStrikes: '+(game.strikesByTeam[game.turn]||0)+'/3 for '+game.turn.toUpperCase()+'\nRed: '+game.teamScores.red+' · Blue: '+game.teamScores.blue);
    }
    if (type === 'mafia') {
      if (action === 'kill' || action === 'inspect' || action === 'role') return send('🔐 Mafia roles and night actions are private. DM the bot: *.mafia role ' + chatId + '* or *.mafia ' + action + ' @player ' + chatId + '*');
      if (action === 'day') {
        if (game.phase!=='night') return send('It is already daytime.');
        if (!isHost(game,sender)) return send('Only the host can call the morning.');
        if (game.nightTarget) {
          const eliminated=game.nightTarget;
          game.alive=game.alive.filter(player=>player!==eliminated);
          if (game.host===eliminated) game.host=game.alive[0] || null;
        }
        const winner=mafiaWin(game);
        if (winner) { end(game,winner); await save(chatId,type,game); return send('🏁 *MAFIA ENDED* — ' + winner.toUpperCase() + ' wins.'); }
        game.phase='day'; game.votes={}; game.nightTarget=null; game.nightVotes={};
        await save(chatId,type,game);
        return send('☀️ *DAY ' + game.round + '*\n' + (game.alive.length<game.players.length?'A player was eliminated overnight.':'No elimination overnight.') + '\nDiscuss, then vote with *.mafia vote @player*.');
      }
      if (action === 'vote') {
        const target=mentionsList[0];
        if (game.phase!=='day' || !game.alive.includes(sender) || !game.alive.includes(target) || target===sender) return send('Vote for one living player during the day: *.mafia vote @player*.');
        game.votes[sender]=target;
        const counts={}; Object.values(game.votes).forEach(value=>counts[value]=(counts[value]||0)+1);
        const selected=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
        if (selected && selected[1] > game.alive.length/2) {
          game.alive=game.alive.filter(player=>player!==selected[0]);
          if (game.host===selected[0]) game.host=game.alive[0] || null;
          const winner=mafiaWin(game);
          if (winner) end(game,winner);
          else { game.phase='night'; game.round++; game.votes={}; game.nightVotes={}; game.nightTarget=null; }
          await save(chatId,type,game);
          return send('🗳️ ' + mention(selected[0]) + ' was eliminated. Role: *' + game.roles[selected[0]].toUpperCase() + '*.' + (winner?'\n🏁 '+winner.toUpperCase()+' wins.':'\n🌙 Night '+game.round+' begins. Mafia: *.mafia kill @player*.'));
        }
        if (Object.keys(game.votes).length >= game.alive.length) {
          game.phase='night'; game.round++; game.votes={}; game.nightVotes={}; game.nightTarget=null;
          await save(chatId,type,game);
          return send('No majority was reached. 🌙 Night ' + game.round + ' begins. Mafia: *.mafia kill @player*.');
        }
        await save(chatId,type,game);
        return send('Vote recorded. ' + Object.keys(game.votes).length + '/' + game.alive.length + ' living players have voted.');
      }
    }
    if (type === 'codenames') {
      if (action === 'clue') {
        const team=game.turn;
        if (game.spymasters[team]!==sender || game.phase!=='clue') return send('Only the active team spymaster can give a clue.');
        const clue=args[1], count=Number(args[2]);
        if (!clue || /\s/.test(clue) || !Number.isInteger(count) || count<1 || count>game.remaining[team]) return send('Use *.codenames clue <one-word-clue> <number>*; the number cannot exceed your remaining agents.');
        game.clue={word:clue,count,remaining:count}; game.phase='guess';
        await save(chatId,type,game);
        return send('🧩 *' + team.toUpperCase() + ' CLUE:* ' + clue + ' (' + count + '). Team, guess with *.codenames guess <word>*.');
      }
      if (action === 'guess') {
        const team=game.turn, word=normalize(args.slice(1).join(' '));
        if (game.phase!=='guess' || !game.teams[team].includes(sender) || sender===game.spymasters[team]) return send('Only a field operative on the active team can guess now.');
        const card=game.board.find(item=>normalize(item.word)===word);
        if (!card || card.revealed) return send('That word is not an unrevealed card on this board.');
        card.revealed=true;
        if (card.team==='assassin') { end(game,team==='red'?'blue':'red'); await save(chatId,type,game); return send('💀 Assassin found. ' + game.result.toUpperCase() + ' wins.'); }
        if (card.team==='neutral') { game.turn=team==='red'?'blue':'red'; game.phase='clue'; game.clue=null; }
        else if (card.team !== team) {
          game.remaining[card.team]--;
          if (game.remaining[card.team]===0) { end(game,card.team); await save(chatId,type,game); return send('🏁 ' + card.team.toUpperCase() + ' wins Codenames!'); }
          game.turn=team==='red'?'blue':'red'; game.phase='clue'; game.clue=null;
        } else {
          game.remaining[team]--;
          if (game.remaining[team]===0) { end(game,team); await save(chatId,type,game); return send('🏁 ' + team.toUpperCase() + ' wins Codenames!'); }
          game.clue.remaining--;
          if (game.clue.remaining<=0) { game.turn=team==='red'?'blue':'red'; game.phase='clue'; game.clue=null; }
        }
        await save(chatId,type,game);
        return send('🟦 ' + card.word + ' revealed as *' + card.team.toUpperCase() + '*.' + (game.status==='active'?'\nNext: '+game.turn.toUpperCase()+' ('+game.phase+').':''));
      }
      if (action === 'board') return send(game.board.map((card,index)=>(index+1)+'. '+(card.revealed?'['+card.team.toUpperCase()+'] ':'')+card.word).join('\n')+'\nTurn: '+game.turn+' · Phase: '+game.phase);
    }
    if (type === 'impostor') {
      if (action === 'clue') {
        if (game.phase!=='clues' || !isPlayer(game,sender) || !roster(game).includes(sender)) return send('You cannot submit a clue now.');
        const clue=args.slice(1).join(' ').trim();
        if (!clue) return send('Submit a clue: *.impostor clue <short clue>*.');
        if (game.clues.some(item=>item.player===sender)) return send('You have already submitted a clue this round.');
        game.clues.push({player:sender,text:clue});
        if (game.clues.length >= roster(game).length) game.phase='vote';
        await save(chatId,type,game);
        return send('🗣️ Clue recorded from ' + mention(sender) + '. (' + game.clues.length + '/' + roster(game).length + ')' + (game.phase==='vote' ? ' All clues are in. Voting is now open.' : ''));
      }
      if (action === 'vote') {
        const target=mentionsList[0];
        if (game.phase!=='vote') return send('Voting opens after every active player has submitted a clue.');
        if (!isPlayer(game,sender) || !roster(game).includes(sender) || !roster(game).includes(target) || target===sender) return send('Vote for a living player: *.impostor vote @player*.');
        if (Object.hasOwn(game.votes,sender)) return send('You have already voted in this round.');
        game.votes[sender]=target;
        const counts={}; Object.values(game.votes).forEach(value=>counts[value]=(counts[value]||0)+1);
        const selected=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
        if (selected && selected[1] > roster(game).length/2) {
          const found=selected[0]===game.impostor;
          end(game,found?'players':'impostor'); await save(chatId,type,game);
          return send('🗳️ ' + mention(selected[0]) + ' was voted out. ' + (found?'The impostor was caught.':'Wrong suspect.') + '\nSecret word: *' + game.secretWord + '*\n🏁 ' + game.result.toUpperCase() + ' win.');
        }
        if (Object.keys(game.votes).length >= roster(game).length) {
          const tied = Object.entries(counts).filter(([,count]) => count === selected[1]).length > 1;
          const found = !tied && selected[0] === game.impostor;
          end(game,found?'players':'impostor');
          await save(chatId,type,game);
          return send((tied ? 'The vote ended in a tie. ' : 'The leading vote was ' + mention(selected[0]) + '. ') + (found ? 'The impostor was caught.' : 'The impostor escaped.') + '\nSecret word: *' + game.secretWord + '*\n🏁 ' + game.result.toUpperCase() + ' win.');
        }
        await save(chatId,type,game);
        return send('Vote recorded: ' + Object.keys(game.votes).length + '/' + roster(game).length + '.');
      }
      if (action === 'reveal' && isHost(game,sender)) {
        end(game, 'revealed'); await save(chatId,type,game);
        return send('🎭 Impostor: ' + mention(game.impostor) + '\nSecret word: *' + game.secretWord + '*');
      }
      if (action === 'clues') return send(game.clues.map(item=>mention(item.player)+': '+item.text).join('\n')||'No clues yet.');
    }
    if (type === 'pictionary') {
      if (action === 'draw') {
        if (sender!==game.artist || !message.message?.imageMessage) return send('Only the current artist can submit a drawing image. Caption the image with *.pictionary draw*.');
        game.phase='guess'; await save(chatId,type,game);
        return send('🖼️ Drawing submitted. Guess with *.pictionary guess <word>*.');
      }
      if (action === 'guess') {
        const answer=normalize(args.slice(1).join(' '));
        if (sender===game.artist || !answer || game.phase!=='guess') return send('Wait for the drawing, then guess with *.pictionary guess <word>*.');
        if (answer===normalize(game.word)) {
          game.scores=game.scores||{}; game.scores[sender]=(game.scores[sender]||0)+2;
          const artist=game.artist; game.artistPoints=game.artistPoints||{}; game.artistPoints[artist]=(game.artistPoints[artist]||0)+1;
          timers.cancel('pictionary:'+chatId);
          await save(chatId,type,game);
          await send('🎉 Correct! ' + mention(sender) + ' earns 2 points; ' + mention(artist) + ' earns 1. The word was *' + game.word + '*.');
          const next=await nextPictionaryRound(sock,chatId,game); await save(chatId,type,game);
          return send(next);
        }
        return send('Not quite. Keep guessing.');
      }
    }
    await save(chatId,type,game);
    return send('Command not recognized for this game. Use *.'+type+' help*.');
  });
}
function startText(type,game) {
  if (type==='familyfeud') return '👨‍👩‍👧‍👦 *FAMILY FEUD STARTED — ROUND ' + game.round + '/' + game.maxRounds + '*\n' + game.question.q + '\nThe team in control answers until three strikes; then the other team gets the board. Families alternate control on each new question. Use *.familyfeud answer <answer>* and *.familyfeud board*.';
  if (type==='mafia') return 'Mafia roles assigned privately. Night phase is active.';
  if (type==='codenames') return '🧩 *CODENAMES STARTED*\n' + game.board.map((card,index)=>(index+1)+'. '+card.word).join('\n') + '\nRed spymaster: '+mention(game.spymasters.red)+' · Blue spymaster: '+mention(game.spymasters.blue);
  if (type==='impostor') return '🎭 *IMPOSTOR STARTED*\nSecret assignments sent privately. Give clues with *.impostor clue <clue>* then vote with *.impostor vote @player*.';
  return 'Pictionary is ready.';
}
function helpText(type,prefix) {
  const commands={
    familyfeud:'start · join <code> red|blue · begin · answer <answer> · board · status · leave · end',
    mafia:'start · join · begin · status · day · vote @player · leave · end; private DM: role GROUP_ID · kill @player GROUP_ID · inspect @player GROUP_ID',
    codenames:'start · join red|blue · begin · clue <word> <number> · guess <word> · board · leave · end; private DM: key GROUP_ID',
    impostor:'start · join · begin · clue <clue> · clues · vote @player · reveal · leave · end; private DM: role GROUP_ID',
    pictionary:'start · join · begin · draw (caption an image) · guess <word> · status · leave · end; private DM: word GROUP_ID'
  };
  return '🎮 *'+type.toUpperCase()+'*\n\n.'+type+' '+commands[type]+'\n\nCreate a lobby, let players join, then the host starts it with *.'+type+' begin*. Private roles and words are sent by DM.';
}
export async function restorePartyGameTimers(sock, chatIds=[]) {
  let restored=0;
  for (const chatId of [...new Set(chatIds.filter(id=>id?.endsWith('@g.us')))]) {
    const game=await load(chatId,'pictionary');
    if (game?.status==='active' && Number(game.deadline)>0) {
      if (game.deadline<=Date.now()) {
        game.phase='expired'; await save(chatId,'pictionary',game);
        await sock.sendMessage(chatId,{text:'⌛ Pictionary round expired. The word was *'+game.word+'*.'});
        const nextNotice=await nextPictionaryRound(sock,chatId,game);
        await save(chatId,'pictionary',game);
        await sock.sendMessage(chatId,{text:nextNotice});
      } else {
        const remaining=game.deadline-Date.now();
        timers.schedule('pictionary:'+chatId,game.deadline,async()=>{
          const activeSocket = global.__forgeSock || sock;
          const latest=await load(chatId,'pictionary');
          if (!latest || latest.status!=='active' || latest.roundId!==game.roundId) return;
          latest.phase='expired'; await save(chatId,'pictionary',latest);
          await activeSocket.sendMessage(chatId,{text:'⌛ Pictionary round expired. The word was *'+latest.word+'*.'});
          const nextNotice=await nextPictionaryRound(activeSocket,chatId,latest);
          await save(chatId,'pictionary',latest);
          await activeSocket.sendMessage(chatId,{text:nextNotice});
        });
      }
      restored++;
    }
  }
  return restored;
}
