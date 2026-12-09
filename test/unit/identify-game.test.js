import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ values: new Map() }));
vi.mock('../../lib/lightweight_store.js', () => ({
  default: {
    getSettingOrThrow: vi.fn(async (chatId, key) => structuredClone(state.values.get(chatId + ':' + key) ?? null)),
    saveSettingVerified: vi.fn(async (chatId, key, value) => {
      state.values.set(chatId + ':' + key, structuredClone(value));
      return true;
    })
  }
}));
vi.mock('../../plugins/daylock.js', () => ({
  isGameAllowed: vi.fn(async () => ({ ok: true }))
}));

import identify, { handleIdentifyContinuity, matchGuessAnswer, getGuessQuestionBankStats, renderClue } from '../../plugins/identify.js';
import { GUESS_QUESTIONS, getGuessQuestionId } from '../../data/guessQuestions.js';

const GROUP = '120363000000000001@g.us';
const HOST = '2348000000001@s.whatsapp.net';
const PLAYER = '2348000000002@s.whatsapp.net';
const sock = { sendMessage: vi.fn(async () => ({ key: { id: 'guess-question-message' } })) };
const context = (senderId = HOST) => ({ chatId: GROUP, senderId, channelInfo: {}, config: { prefix: '.' } });
const message = (senderId = HOST, text = '.identify') => ({
  key: { remoteJid: GROUP, participant: senderId },
  message: { conversation: text }
});
const run = (sender, args) => identify.handler(
  sock,
  message(sender, '.identify ' + args.join(' ')),
  args,
  context(sender)
);
const reply = (sender, text, stanzaId = 'guess-question-message') => ({
  key: { remoteJid: GROUP, participant: sender },
  message: {
    extendedTextMessage: {
      text,
      contextInfo: { stanzaId, participant: '2348000000000@s.whatsapp.net' }
    }
  }
});

describe('GUESS game', () => {
  beforeEach(() => {
    state.values.clear();
    sock.sendMessage.mockClear();
    sock.sendMessage.mockResolvedValue({ key: { id: 'guess-question-message' } });
  });

  it('tracks question-level editorial status and source citations without bulk-clearing the seed bank', () => {
    const reviewed = GUESS_QUESTIONS.filter(question => question.reviewStatus === 'editorially-reviewed');
    const unreviewed = GUESS_QUESTIONS.filter(question => question.reviewStatus === 'initial-seed');
    expect(reviewed).toHaveLength(1007);
    expect(reviewed.every(question => question.sourceUrl.startsWith('https://') || question.sourceUrl.startsWith('http://'))).toBe(true);
    expect(unreviewed).toHaveLength(0);
  });

  it('uses the verified 1998 African Championships men’s 100m champion', () => {
    const question = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian athlete won the men’s 100 metres at the 1998 African Championships?');
    expect(question.answer).toBe('Seun Ogunkoya');
    expect(question.reviewStatus).toBe('editorially-reviewed');
    expect(question.sourceUrl).toContain('worldathletics.org');
  });

  it('uses regionally appropriate Igbo morning greeting and precise history/geography wording', () => {
    const greeting = GUESS_QUESTIONS.find(item => item.prompt === 'Which Igbo morning greeting asks whether someone has woken up?');
    expect(greeting.answer).toBe('Ị bọọla chi?');
    expect(greeting.acceptedAnswers).toContain('I saala chi');
    expect(greeting.reviewStatus).toBe('editorially-reviewed');
    const nndp = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian nationalist founded the Nigerian National Democratic Party?');
    expect(nndp.answer).toBe('Herbert Macaulay');
    const biafra = GUESS_QUESTIONS.find(item => item.prompt === 'Which former Nigerian region did Biafra secede from in 1967?');
    expect(biafra.answer).toBe('Eastern Region');
    const river = GUESS_QUESTIONS.find(item => item.prompt === 'Which river forms part of the boundary between Nigeria and Niger before flowing towards Lake Chad?');
    expect(river.answer).toBe('Komadugu Yobe');
  });

  it('corrects the newspaper acquisition and Chappal Waddi mountain-range clues', () => {
    const paper = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian nationalist bought the Lagos Daily News in 1927?');
    expect(paper.answer).toBe('Herbert Macaulay');
    const womenWar = GUESS_QUESTIONS.find(item => item.prompt === 'Which women’s protest movement took place in southeastern Nigeria in 1929?');
    expect(womenWar.answer).toBe('Aba Women’s War');
    const mountains = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian mountain range includes Chappal Waddi?');
    expect(mountains.answer).toBe('Gotel Mountains');
    expect(mountains.reviewStatus).toBe('editorially-reviewed');
  });

  it('uses precise source-reviewed heritage, constitutional and mountain geography clues', () => {
    const benin = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian city is home to the National Museum that displays the Benin Bronzes?');
    expect(benin.answer).toBe('Lagos');
    const constitution = GUESS_QUESTIONS.find(item => item.prompt === 'Which colonial governor’s constitution came into effect in Nigeria in 1946?');
    expect(constitution.answer).toBe('Arthur Richards');
    const mountain = GUESS_QUESTIONS.find(item => item.prompt === 'What is the approximate elevation of Gangirwal, the highest point in the Gotel Mountains?');
    expect(mountain.answer).toBe('2,400 metres');
    const park = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian national park extends along the Nigeria–Cameroon border in Taraba and Adamawa?');
    expect(park.answer).toBe('Gashaka-Gumti National Park');
  });

  it('uses accurate literary, music and Nigerian food clue classifications', () => {
    const achebe = GUESS_QUESTIONS.find(item => item.prompt === 'Which Chinua Achebe memoir was published posthumously in 2012?');
    expect(achebe.answer).toBe('There Was a Country');
    const burna = GUESS_QUESTIONS.find(item => item.prompt === 'Which Burna Boy album was nominated for Best World Music Album at the 2020 Grammys?');
    expect(burna.answer).toBe('African Giant');
    const jollof = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian rice dish is commonly cooked with tomatoes, pepper and spices?');
    expect(jollof.answer).toBe('Jollof rice');
    const edikang = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian soup is popularly prepared with waterleaf and fluted pumpkin leaves?');
    expect(edikang.answer).toBe('Edikang ikong');
  });

  it('checks source-reviewed Nigerian heritage, food, geography and constitutional clues', () => {
    const waterfall = GUESS_QUESTIONS.find(item => item.prompt === 'Which famous waterfall is located in Erin-Ijesha, Osun State?');
    expect(waterfall.answer).toBe('Olumirin Waterfalls');
    const park = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian national park contains the Gotel Mountains near the Nigeria–Cameroon border?');
    expect(park.answer).toBe('Gashaka-Gumti National Park');
    const constitution = GUESS_QUESTIONS.find(item => item.prompt === 'Which 1946 constitution established Nigeria’s three regions as fundamental political units?');
    expect(constitution.answer).toBe('Richards Constitution');
    const snack = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian street snack is made from roasted corn?');
    expect(snack.answer).toBe('Roasted corn');
  });

  it('verifies source-reviewed Nigerian food, language, heritage and music clues', () => {
    const pap = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian breakfast food is made from fermented maize and is often eaten with akara?');
    expect(pap.answer).toBe('Pap');
    const languages = GUESS_QUESTIONS.find(item => item.prompt === 'Which three languages are commonly described as Nigeria’s major indigenous languages?');
    expect(languages.answer).toBe('Hausa, Igbo and Yoruba');
    const peak = GUESS_QUESTIONS.find(item => item.prompt === 'Which peak is located in the Gotel Mountains in Taraba State near the Cameroon border?');
    expect(peak.answer).toBe('Chappal Waddi');
    const warrior = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian highlife musician left the Oriental Brothers in 1980 to form his own ensemble?');
    expect(warrior.answer).toBe('Dr Sir Warrior');
  });

  it('checks source-reviewed constitutional, historical, heritage and Tiv-language clues', () => {
    const tiv = GUESS_QUESTIONS.find(item => item.prompt === 'Which Tiv term refers to the starchy food, pounded or stirred, that is eaten with soups?');
    expect(tiv.answer).toBe('Ruam');
    expect(tiv.acceptedAnswers).toContain('Ruam Kumen');
    const nationalTheatre = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian city is home to the National Theatre, a major performing-arts landmark?');
    expect(nationalTheatre.answer).toBe('Lagos');
    const river = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian river is the principal tributary that joins the Niger at Lokoja?');
    expect(river.answer).toBe('Benue River');
    const empire = GUESS_QUESTIONS.find(item => item.prompt === 'Which pre-colonial Yoruba city-state was a major centre of the Oyo Empire?');
    expect(empire.answer).toBe('Oyo-Ile');
  });

  it('checks source-reviewed Nigerian literature, cuisine, landmark and music clues', () => {
    const historian = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian historian wrote A History of the Yoruba?');
    expect(historian.answer).toBe('Samuel Johnson');
    const yam = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian dish is made by boiling yam and pounding it into a smooth dough?');
    expect(yam.answer).toBe('Pounded yam');
    const rock = GUESS_QUESTIONS.find(item => item.prompt === 'Which famous Nigerian rock formation is located in Niger State along the Kaduna–Abuja Highway?');
    expect(rock.answer).toBe('Zuma Rock');
    const mosque = GUESS_QUESTIONS.find(item => item.prompt === 'Which architectural firm designed the National Mosque in Abuja?');
    expect(mosque.answer).toBe('AIM Consultants Limited');
  });

  it('corrects the Argungu, Richards Constitution, Chief Justice, poetry and Owu Falls clues', () => {
    const argungu = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian state hosts the annual Argungu International Fishing and Cultural Festival?');
    expect(argungu.answer).toBe('Kebbi State');
    const richards = GUESS_QUESTIONS.find(item => item.prompt === 'In what year did the Richards Constitution come into force in Nigeria?');
    expect(richards.answer).toBe('1946');
    const cj = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian jurist became the first indigenous Chief Justice of Nigeria?');
    expect(cj.answer).toBe('Adetokunbo Ademola');
    const poet = GUESS_QUESTIONS.find(item => item.prompt === 'Which Ghanaian poet wrote The Anvil and the Hammer?');
    expect(poet.answer).toBe('Kofi Awoonor');
    const falls = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian state is home to Owu Falls near Owa-Onire and Owa-Kajola?');
    expect(falls.answer).toBe('Kwara State');
  });

  it('corrects the Macpherson, 1959 election, 1979 constitution and Persia clues', () => {
    const macpherson = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian governor initiated the process that led to the 1950 Ibadan Constitutional Conference?');
    expect(macpherson.answer).toBe('John Macpherson');
    const npc = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian political party won the most seats in the 1959 federal election?');
    expect(npc.answer).toBe("Northern People's Congress");
    const constitution = GUESS_QUESTIONS.find(item => item.prompt === 'Which bodies prepared and debated the draft that became Nigeria’s 1979 Constitution?');
    expect(constitution.answer).toBe('Constitution Drafting Committee and Constituent Assembly');
    const porsche = GUESS_QUESTIONS.find(item => item.prompt === 'Which German automaker makes the 911 and Cayenne?');
    expect(porsche.answer).toBe('Porsche');
  });

  it('checks UNESCO and Olympic source-reviewed facts and records', () => {
    const sukur = GUESS_QUESTIONS.find(item => item.prompt === 'Which three UNESCO criteria were used to inscribe the Sukur Cultural Landscape?');
    expect(sukur.answer).toBe('Criteria iii, v and vi');
    const core = GUESS_QUESTIONS.find(item => item.prompt === 'What is the area of the core zone of the Sukur Cultural Landscape, in hectares?');
    expect(core.answer).toBe('764.4 hectares');
    const boycott = GUESS_QUESTIONS.find(item => item.prompt === 'Which Summer Olympic Games did Nigeria boycott?');
    expect(boycott.answer).toBe('Montreal 1976');
    const relay = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian women’s relay team won silver in the 4 × 400 metres at the 1996 Atlanta Olympics?');
    expect(relay.answer).toBe('Nigeria women’s 4 × 400 metres relay team');
  });

  it('checks source-reviewed satellite, agency, geography and elected-office facts', () => {
    const nigeriaSat = GUESS_QUESTIONS.find(item => item.prompt === 'What was the name of Nigeria’s first Earth-observation satellite launched in 2003?');
    expect(nigeriaSat.answer).toBe('NigeriaSat-1');
    const commsSat = GUESS_QUESTIONS.find(item => item.prompt === 'What is the name of Nigeria’s first communication satellite?');
    expect(commsSat.answer).toBe('NigComSat-1');
    const deputy = GUESS_QUESTIONS.find(item => item.prompt === 'Who was Nigeria’s first elected female deputy governor?');
    expect(deputy.answer).toBe('Alhaja Sinatu Ojikutu');
    const river = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian river flows through the city of Ibadan?');
    expect(river.answer).toBe('Ona River');
  });

  it('checks corrected Itsekiri, Senate, satellite and archaeological records', () => {
    const warri = GUESS_QUESTIONS.find(item => item.prompt === 'Which Itsekiri festival marks the annual coronation anniversary of the Olu of Warri?');
    expect(warri.answer).toBe('Oye-Ekoro Festival');
    const okadigbo = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian Senate President was removed from office in August 2000 amid allegations of financial impropriety?');
    expect(okadigbo.answer).toBe('Chuba Okadigbo');
    const igboUkwu = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian archaeological site yielded the bronze objects that are sometimes dated to around the ninth century?');
    expect(igboUkwu.answer).toBe('Igbo-Ukwu');
    const nigercomsat = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian satellite was launched in 2007 to provide communications services?');
    expect(nigercomsat.answer).toBe('NigComSat-1');
  });

  it('checks source-reviewed textile, university, theatre and football-club facts', () => {
    const akwete = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian town is famous for the production of Akwete cloth?');
    expect(akwete.answer).toBe('Akwete');
    const ofala = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian state is associated with the annual Ofala Festival of the Obi of Onitsha?');
    expect(ofala.answer).toBe('Anambra State');
    const ekwe = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian traditional instrument is a slit wooden drum used to send messages?');
    expect(ekwe.answer).toBe('Ekwe');
    const rangers = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian football club is based in Enugu and is nicknamed the Flying Antelopes?');
    expect(rangers.answer).toBe('Rangers International');
  });

  it('renders clarified Eastern Region premiership and University of Ife clues', () => {
    const prompts = [
      'Who was appointed Premier of the Eastern Region when the formal premiership was established in October 1954?',
      'Which Nigerian university was originally named the University of Ife before being renamed in 1987?'
    ];
    for (const prompt of prompts) {
      const question = GUESS_QUESTIONS.find(item => item.prompt === prompt);
      expect(question).toBeTruthy();
      expect(renderClue(question.prompt).endsWith('_____.')).toBe(true);
    }
  });

  it('source-checks the state-capital bank against INEC and clarifies Nigeria’s 774 total', () => {
    const capitalQuestions = GUESS_QUESTIONS.filter(question =>
      /^Which Nigerian state (?:has the capital city|is home to the city of)/i.test(question.prompt)
    );
    expect(capitalQuestions).toHaveLength(30);
    expect(capitalQuestions.every(question =>
      question.reviewStatus === 'editorially-reviewed' &&
      question.sourceUrl === 'https://www.inecnigeria.org/about/state-offices'
    )).toBe(true);
    const replacementPrompts = [
      'Which two Nigerian states share the Foge Islands Ramsar site?',
      'Which Nigerian state is home to the Kuyambana Game Reserve?',
      'Which two Nigerian states share the Nguru Lake and Marma Channel Ramsar complex?',
      'Which Nigerian state contains Maladumba Lake, a Ramsar wetland?',
      'Which Nigerian state contains Dagona Sanctuary Lake, a Ramsar site?',
      'Which Nigerian state is known for the salt deposits at Okposi and Uburu?',
      'Which Nigerian state is home to Arinta Waterfalls at Ipole-Iloro?',
      'Which Nigerian state contains the Pandam and Wase Lakes Ramsar site?',
      'Which Nigerian state is home to Ikwe Holiday Resort in Gwer East?',
      'Which Nigerian state contains the Sukur Cultural Landscape, a UNESCO World Heritage Site?',
      'Which Nigerian state contains the Lake Chad Wetlands Ramsar site?',
      'Which Nigerian state is home to Mungo Park House in Asaba?',
      'Which Nigerian state contains the Apoi Creek Forests Ramsar site?',
      'Which Nigerian state is home to the Igogo Festival, held in Owo?',
      'In which village did the 1929 Women’s War begin?',
      'Which Nigerian activist led the 1947 Abeokuta Women’s Revolt against the Alake?',
      'Which Nigerian mathematician became the first Nigerian woman to earn a doctorate in 1963?',
      'In which year did Grace Alele-Williams become the first female Vice-Chancellor of the University of Benin?',
      'In which year did Louis Edet become Nigeria’s first indigenous Inspector-General of Police?',
      'Which Nigerian woman led the 1929 women’s protests in Oloko, near Aba?',
      'Which Nigerian activist led the Abeokuta Women’s Union and campaigned against colonial taxation?',
      'Which Nigerian woman became the first female member of the Federal Parliament in 1960?',
      'Which Nigerian woman became the country’s first elected female senator in 1983?',
      'Which Nigerian woman mathematician became the first female vice-chancellor of a Nigerian university, at the University of Benin?',
      'Which Nigerian nationalist served as the first indigenous Inspector-General of Police?',
      'Who was Nigeria’s first indigenous Speaker of the House of Representatives?',
      'Which Nigerian politician was the first Senate President of the Fourth Republic?',
      'Which Nigerian woman was elected to the Eastern Regional House of Assembly in 1961?',
      'Which Nigerian activist founded the Aba Market Women Association?',
      'Which Nigerian woman was a prominent anti-colonial activist and founder of the Nigerian Women’s Union?',
      'Which Nigerian state is home to the ancient Nri Kingdom?',
      'Which Nigerian state is home to Awhum Waterfall, a cave-and-waterfall site in Udi LGA?',
      'Which natural warm spring is located within Yankari National Park?',
      'Which Nigerian state is home to Olowo Wildlife Park in Owo?',
    ];
    for (const prompt of replacementPrompts) {
      const question = GUESS_QUESTIONS.find(item => item.prompt === prompt);
      expect(question).toBeTruthy();
      expect(question.reviewStatus).toBe('editorially-reviewed');
      expect(question.sourceUrl.startsWith('https://')).toBe(true);
      expect(renderClue(question.prompt).includes('_____')).toBe(true);
    }
    const lga = GUESS_QUESTIONS.find(question =>
      question.prompt === 'How many local government areas and FCT area councils are counted together in Nigeria’s commonly cited total?'
    );
    expect(lga.answer).toBe('774');
    expect(lga.hints[0]).toContain('768');
    expect(lga.hints[1]).toContain('six area councils');
  });

  it('distinguishes the Federal Capital Territory from Nigeria’s 36 states', () => {
    const aso = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian federal territory contains the Aso Rock formation?');
    const states = GUESS_QUESTIONS.find(item => item.prompt === 'How many states make up the Federal Republic of Nigeria under Section 3 of the Constitution?');
    expect(aso.answer).toBe('Federal Capital Territory');
    expect(states.answer).toBe('36');
    expect(aso.reviewStatus).toBe('editorially-reviewed');
    expect(states.reviewStatus).toBe('editorially-reviewed');
  });

  it('distinguishes the Nigerian Youth Movement founders and Margaret Ekpo’s 1953 appointment', () => {
    const ikoli = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian journalist was among the founding members of the Lagos Youth Movement in 1934?');
    const ekpo = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian woman was appointed a special member of the Eastern House of Assembly in 1953?');
    expect(ikoli.answer).toBe('Ernest Ikoli');
    expect(ekpo.answer).toBe('Margaret Ekpo');
    expect(ikoli.reviewStatus).toBe('editorially-reviewed');
    expect(ekpo.reviewStatus).toBe('editorially-reviewed');
  });

  it('checks sourced Nigerian women’s political-history corrections', () => {
    const oloko = GUESS_QUESTIONS.find(item => item.prompt === 'In which village did the 1929 Women’s War begin?');
    const abeokuta = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian activist led the 1947 Abeokuta Women’s Revolt against the Alake?');
    const wuraola = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian woman became the first female member of the Federal Parliament in 1960?');
    const franca = GUESS_QUESTIONS.find(item => item.prompt === 'Which Nigerian woman became the country’s first elected female senator in 1983?');
    expect(oloko.answer).toBe('Oloko');
    expect(abeokuta.answer).toBe('Funmilayo Ransome-Kuti');
    expect(wuraola.answer).toBe('Wuraola Esan');
    expect(franca.answer).toBe('Franca Afegbua');
    for (const question of [oloko, abeokuta, wuraola, franca]) {
      expect(question.reviewStatus).toBe('editorially-reviewed');
      expect(question.sourceUrl.startsWith('https://')).toBe(true);
    }
  });

  it('source-checks every state-capital and national-symbol clue', () => {
    const capitals = GUESS_QUESTIONS.filter(question =>
      question.category === 'state' &&
      (/^What is the capital of .* State\?$/i.test(question.prompt) ||
       /^Which Nigerian state has .* as its capital\?$/i.test(question.prompt))
    );
    const symbols = GUESS_QUESTIONS.filter(question => question.category === 'national-symbols');
    expect(capitals).toHaveLength(37);
    expect(symbols).toHaveLength(10);
    expect(capitals.every(question => question.reviewStatus === 'editorially-reviewed' && question.sourceUrl === 'https://www.justice.gov.ng/wp-content/uploads/2020/09/Nigerian-Constitution.pdf#page=137')).toBe(true);
    expect(symbols.every(question => question.reviewStatus === 'editorially-reviewed' && question.sourceUrl === 'https://nigeriahighcommissionkenya.org/nigeria/symbols')).toBe(true);
    expect(symbols.find(question => question.prompt === 'What does the white band on Nigeria’s flag symbolise?').answer).toBe('Peace and unity');
  });

  it('source-checks Nigerian state nicknames and Adamawa’s creation history', () => {
    const prompts = [
      'Which Nigerian state is popularly called the State of Harmony?',
      'Which Nigerian state is nicknamed the Centre of Excellence?',
      'Which Nigerian state is known as the Coal City State?',
      'Which Nigerian state is called the Gateway State?',
      'Which Nigerian state was created in 1991 from the old Gongola State and has Yola as its capital?'
    ];
    for (const prompt of prompts) {
      const question = GUESS_QUESTIONS.find(item => item.prompt === prompt);
      expect(question).toBeTruthy();
      expect(question.reviewStatus).toBe('editorially-reviewed');
      expect(question.sourceUrl.startsWith('https://')).toBe(true);
    }
  });

  it('ships more than 1,000 unique questions, with at least 200 per difficulty and a Nigeria-first mix', () => {
    const stats = getGuessQuestionBankStats();
    expect(stats.total).toBeGreaterThan(1000);
    for (const difficulty of ['easy', 'normal', 'hard', 'extreme']) {
      expect(stats.byDifficulty[difficulty]).toBeGreaterThanOrEqual(200);
    }
    expect(new Set(GUESS_QUESTIONS.map(question => question.id)).size).toBe(GUESS_QUESTIONS.length);
    expect(GUESS_QUESTIONS.every(question => question.id === getGuessQuestionId(question.prompt))).toBe(true);
    expect(GUESS_QUESTIONS.every(question => question.prompt && question.answer)).toBe(true);
    const nigeriaCount = GUESS_QUESTIONS.filter(question => question.region === 'nigeria').length;
    expect(nigeriaCount / GUESS_QUESTIONS.length).toBeGreaterThanOrEqual(0.75);
  });

  it('converts plural, symbol-definition and activity prompts into natural fill-in clues', () => {
    expect(renderClue('What are the two colours on Nigeria’s national flag?'))
      .toBe('The two colours on Nigeria’s national flag are _____.');
    expect(renderClue('What does the white band on Nigeria’s flag symbolise?'))
      .toBe('The white band on Nigeria’s flag symbolises _____.');
    expect(renderClue('What do the white horses supporting Nigeria’s coat of arms represent?'))
      .toBe('The white horses supporting Nigeria’s coat of arms represent _____.');
    expect(renderClue('What do the white Y-shaped bands on Nigeria’s coat of arms represent?'))
      .toBe('The white Y-shaped bands on Nigeria’s coat of arms represent _____.');
    expect(renderClue('What historic industrial activity is especially documented by the remains at Sukur?'))
      .toBe('The historic industrial activity especially documented by the remains at Sukur is _____.');
    expect(renderClue('What title is used for the traditional political and spiritual head of the Sukur community?'))
      .toBe('The title used for the traditional political and spiritual head of the Sukur community is _____.');
  });

  it('accepts canonical answers, aliases, answer-containing replies and minor spelling errors', () => {
    const question = { answer: 'Davido', acceptedAnswers: ['David Adeleke'] };
    expect(matchGuessAnswer(question, 'DAVIDO!')).toBe(true);
    expect(matchGuessAnswer(question, 'I think the answer is Davido')).toBe(true);
    expect(matchGuessAnswer(question, 'Davidu')).toBe(true);
    expect(matchGuessAnswer(question, 'David Adeleke')).toBe(true);
    expect(matchGuessAnswer(question, 'Wizkid')).toBe(false);
  });

  it('starts a 15-question session with a timed round and a posted question ID', async () => {
    await run(HOST, ['easy']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    expect(game).toMatchObject({
      type: 'identify',
      status: 'active',
      host: HOST,
      difficulty: 'easy',
      questionIndex: 0,
      roundDurationMs: 20_000,
      questionMessageId: 'guess-question-message'
    });
    expect(game.questionIds).toHaveLength(15);
    expect(game.closesAt).toBeGreaterThan(game.roundStartedAt);
    expect(game.roundToken).toBeTruthy();
  });

  it('accepts a direct reply from any group member and immediately advances on the first correct answer', async () => {
    await run(HOST, ['normal']);
    const before = state.values.get(GROUP + ':partyGame_identify');
    const question = GUESS_QUESTIONS.find(item => item.id === before.questionIds[0]);
    const handled = await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, question.answer), PLAYER);
    const after = state.values.get(GROUP + ':partyGame_identify');
    expect(handled).toBe(true);
    expect(after.questionIndex).toBe(1);
    expect(after.scores[PLAYER]).toBeGreaterThan(15);
    expect(after.questionMessageId).toBe('guess-question-message');
    expect(sock.sendMessage).toHaveBeenCalled();
  });

  it('acknowledges an incorrect guess without revealing the answer or advancing', async () => {
    await run(HOST, ['hard']);
    const before = state.values.get(GROUP + ':partyGame_identify');
    const handled = await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, 'definitely incorrect'), PLAYER);
    const after = state.values.get(GROUP + ':partyGame_identify');
    expect(handled).toBe(true);
    expect(after.questionIndex).toBe(before.questionIndex);
    expect(after.scores).toEqual({});
    expect(after.submittedBy[PLAYER].answer).toBe('definitely incorrect');
    expect(sock.sendMessage).toHaveBeenCalledWith(
      GROUP,
      expect.objectContaining({ text: expect.stringContaining('Guess submitted') }),
      expect.any(Object)
    );
  });

  it('locks each player to one submission per question', async () => {
    await run(HOST, ['easy']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    const question = GUESS_QUESTIONS.find(item => item.id === game.questionIds[0]);
    await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, 'wrong first guess'), PLAYER);
    await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, question.answer), PLAYER);
    const updated = state.values.get(GROUP + ':partyGame_identify');
    expect(updated.questionIndex).toBe(0);
    expect(updated.scores[PLAYER]).toBeUndefined();
    expect(updated.submittedBy[PLAYER].answer).toBe('wrong first guess');
  });

  it('ignores messages that do not reply to the exact current question', async () => {
    await run(HOST, ['easy']);
    const game = state.values.get(GROUP + ':partyGame_identify');
    const question = GUESS_QUESTIONS.find(item => item.id === game.questionIds[0]);
    const handled = await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, question.answer, 'some-other-message'), PLAYER);
    expect(handled).toBe(false);
    expect(state.values.get(GROUP + ':partyGame_identify').questionIndex).toBe(0);
  });

  it('reveals the answer and advances automatically when the round timer expires', async () => {
    vi.useFakeTimers();
    try {
      await run(HOST, ['easy']);
      const before = state.values.get(GROUP + ':partyGame_identify');
      const firstQuestion = GUESS_QUESTIONS.find(item => item.id === before.questionIds[0]);
      await vi.advanceTimersByTimeAsync(20_000);
      const after = state.values.get(GROUP + ':partyGame_identify');
      expect(after.questionIndex).toBe(1);
      expect(sock.sendMessage).toHaveBeenCalledWith(
        GROUP,
        expect.objectContaining({ text: expect.stringContaining(firstQuestion.answer) }),
        undefined
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('uses the intended timed windows for all difficulty levels', async () => {
    for (const [difficulty, duration] of Object.entries({ easy: 20_000, normal: 30_000, hard: 45_000, extreme: 60_000 })) {
      state.values.clear();
      await run(HOST, [difficulty]);
      expect(state.values.get(GROUP + ':partyGame_identify').roundDurationMs).toBe(duration);
      await run(HOST, ['stop']);
    }
  });

  it('does not recycle questions for the same group and difficulty across sessions', async () => {
    await run(HOST, ['easy']);
    await run(HOST, ['stop']);
    const history = state.values.get(GROUP + ':identifyQuestionHistory');
    expect(history.easy).toHaveLength(15);
    await run(HOST, ['easy']);
    const nextGame = state.values.get(GROUP + ':partyGame_identify');
    expect(nextGame.status).toBe('active');
    expect(nextGame.questionIds).toHaveLength(15);
    expect(nextGame.questionIds.some(questionId => history.easy.includes(questionId))).toBe(false);
  });

  it('rejects starting a second session while one is active', async () => {
    await run(HOST, ['extreme']);
    await run(PLAYER, ['easy']);
    expect(state.values.get(GROUP + ':partyGame_identify').difficulty).toBe('extreme');
  });
  it('renders the editorially revised clues as fill-in-the-blank clues', () => {
    const revisedPrompts = [
      'Which Nigerian athlete earned silver in the women’s long jump at the 1997 World Indoor Championships?',
      'Which Nigerian athlete won bronze in the women’s 4 × 100 metres relay at the 1990 Commonwealth Games?',
      'Which year marks the founding of Enyimba Football Club?',
      'Which year marks the founding of the West African Pilot by Nnamdi Azikiwe?',
      'Who is the central figure in the Durbar procession in Kano?',
      'How many processions make up the Durbar in Kano?',
      'Which novel was Buchi Emecheta’s first, published in 1972?',
      'Which novel was Ben Okri’s first?',
      'Which novel by Elechi Amadi centres on a dispute between two villages over a fertile pond?',
      'Which poem by Gabriel Okara explores the disrespect shown to Nigerian culture by European visitors?',
      'Which Nigerian hurdler claimed her third consecutive African Games women’s 100 metres hurdles title in 2024?',
      'Which Nigerian long jumper won the women’s long jump at the 2022 Commonwealth Games?',
      'Which Nigerian state contains the Shiroro Hydroelectric Power Station?',
      'Nnamdi Azikiwe’s federal legislative office before becoming Governor-General was _____.',
      'Which month marks the beginning of the Yoruba Traditional New Year at the Sango Festival of Oyo?',
      'What are the two Eid celebrations marked by Durbar in Kano?',
      'Which Nigerian athlete won bronze as part of Nigeria’s women’s 4 × 100 metres relay at the 1992 Barcelona Olympics?',
      'Which Nigerian sprinter won the women’s 100 metres at the 1998 African Championships?',
      'Which Nigerian long jumper won bronze in the women’s long jump at the 2019 World Athletics Championships?',
      'Which Nigerian long jumper won silver in the women’s long jump at the 2022 World Athletics Championships?',
      'Which university in Zaria was named after Ahmadu Bello?',
      'Which year marks the end of the Nigerian Civil War under Yakubu Gowon?',
      'Which year marks the first publication of Chinua Achebe’s Things Fall Apart?',
      'Which Nigerian football club won the Nigeria FA Cup in 2013?',
      'Which Anambra town is home to Agulu Lake?',
      'Which street in Benin City is renowned for traditional bronze casters using the lost-wax technique?',
      'Which sacred forest in Ondo State was made famous by D.O. Fagunwa’s novels?',
      'Who interprets the signs in the Ifa divination system?',
      'Which wetlands in northeastern Nigeria are formed where the Hadejia and Jama’are rivers meet?',
      'Which Nigerian striker scored 37 goals for the Super Eagles in 58 appearances?',
      'Which university was founded in 1962 as the University of Ife and later renamed in honour of Obafemi Awolowo?',
      'Which Nigerian communication satellite was launched in December 2011 as a replacement for NigComSat-1?',
      'Which Nigerian quarter-miler set the men’s 400 metres national record of 44.17 seconds in 1987?',
      'Which Nigerian footballer was part of Ajax’s 1995 UEFA Champions League-winning squad?',
      'Who scored Nigeria’s winning goal in the 1996 Olympic men’s football final against Argentina?',
      'Which Nigerian hurdler won the women’s 100 metres hurdles at the 1999 All-Africa Games?',
      'Which weight division did Nojim Maiyegun compete in when he won Olympic bronze at Tokyo 1964?',
      'Which Nigerian state is home to Nok village, from which the Nok culture takes its name?',
      'Which Nok archaeological site is known for some of Nigeria’s earliest iron-smelting furnaces?',
      'Who first discovered the Igbo-Ukwu bronzes while digging a water cistern in 1938?',
      'Which archaeologist led the major excavations at Igbo-Ukwu from 1959 to 1960?',
      'In which Nigerian city is Enyimba Football Club based?',
      'Which Nigerian sprinter won the men’s 100 metres at the 1996 World Junior Championships?',
      'Which Nigerian sprinter won the men’s 200 metres at the 1999 All-Africa Games?',
      'Which Nigerian club won the CAF Cup in 1994?',
      'Which Nigerian club won the inaugural CAF Cup in 1992?',
      'Which Nigerian athlete also represented Nigeria in football at the 1991 FIFA Women’s World Cup before winning Olympic long-jump gold?',
      'In which weight class did Blessing Oborududu win the silver medal at Tokyo 2020?',
      'Which Nigerian-born sprinter won the men’s 100 metres silver at the 2004 Athens Olympics while representing Portugal?',
      'Which Nigerian sprinter won the men’s 200 metres at the 1996 World Junior Championships?',
      'What time did Nigeria’s women’s 4 × 400 metres relay team record when winning silver at Atlanta 1996?',
      'Which Nigerian runner anchored the silver-medal women’s 4 × 400 metres relay team at Atlanta 1996?',
      'What time did Nigeria’s women’s 4 × 100 metres relay team run to win bronze at Barcelona 1992?',
      'Which team did Nigeria defeat 4–3 after extra time in the 1996 Olympic men’s football semi-final?',
      'What was the scoreline in Nigeria’s men’s football final against Argentina at Atlanta 1996?',
      'Which method transmits the skills related to Durbar in Kano?'
    ];
    for (const prompt of revisedPrompts) {
      const question = GUESS_QUESTIONS.find(item => item.prompt === prompt);
      expect(question).toBeTruthy();
      const rendered = renderClue(question.prompt);
      expect(rendered.endsWith('_____.')).toBe(true);
    }
  });



  it('sends the next question after a timed-out round that received an attempt', async () => {
    vi.useFakeTimers();
    try {
      await run(HOST, ['easy']);
      const active = state.values.get(GROUP + ':partyGame_identify');
      await handleIdentifyContinuity(sock, GROUP, reply(PLAYER, 'not-the-answer', active.questionMessageId), PLAYER);

      await vi.advanceTimersByTimeAsync(20_000);

      const next = state.values.get(GROUP + ':partyGame_identify');
      expect(next.questionIndex).toBe(1);
      expect(next.noParticipationExpiresAt).toBeUndefined();
      expect(sock.sendMessage).toHaveBeenCalledWith(
        GROUP,
        expect.objectContaining({ text: expect.stringContaining('QUESTION 2/15') }),
        undefined
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('pauses for five minutes when nobody submits and resumes on a reply of next', async () => {
    vi.useFakeTimers();
    let messageNumber = 0;
    sock.sendMessage.mockImplementation(async () => ({ key: { id: 'guess-msg-' + (++messageNumber) } }));
    try {
      await run(HOST, ['easy']);
      await vi.advanceTimersByTimeAsync(20_000);

      const held = state.values.get(GROUP + ':partyGame_identify');
      expect(held.questionIndex).toBe(1);
      expect(held.noParticipationExpiresAt).toBe(Date.now() + 5 * 60 * 1000);
      expect(held.noParticipationMessageId).toBe('guess-msg-4');

      const handled = await handleIdentifyContinuity(
        sock,
        GROUP,
        reply(PLAYER, 'next', held.noParticipationMessageId),
        PLAYER
      );
      const resumed = state.values.get(GROUP + ':partyGame_identify');
      expect(handled).toBe(true);
      expect(resumed.questionIndex).toBe(1);
      expect(resumed.noParticipationExpiresAt).toBeUndefined();
      expect(resumed.questionMessageId).toBe('guess-msg-5');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends and announces the session when nobody replies next within five minutes', async () => {
    vi.useFakeTimers();
    let messageNumber = 0;
    sock.sendMessage.mockImplementation(async () => ({ key: { id: 'guess-expiry-' + (++messageNumber) } }));
    try {
      await run(HOST, ['easy']);
      await vi.advanceTimersByTimeAsync(20_000);
      const held = state.values.get(GROUP + ':partyGame_identify');
      expect(held.noParticipationExpiresAt).toBeGreaterThan(Date.now());

      await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 1000);
      const ended = state.values.get(GROUP + ':partyGame_identify');
      expect(ended.status).toBe('finished');
      expect(ended.finishReason).toBe('no-participation');
      expect(sock.sendMessage).toHaveBeenCalledWith(
        GROUP,
        expect.objectContaining({ text: expect.stringContaining('GUESS SESSION ENDED: NO PARTICIPATION') }),
        undefined
      );
    } finally {
      vi.useRealTimers();
    }
  });

});
