import { WORDS } from './hangmanWords.js';

// Offline, deterministic game lexicon. Keep this data local: gameplay must never
// make dictionary API requests or introduce network/CPU spikes.
const TWO_LETTER_WORDS = `
aa ab ad ae ag ah ai al am an ar as at aw ax ay
ba be bi bo by
da de do
ed ef eh el em en er es et ew ex
fa fe
gi go
ha he hi hm ho
id if in is it
jo
ka ki
la li lo
ma me mi mm mo mu my
na ne no nu
od oe of oh oi ok om on op or os ow ox oy
pa pe pi po
qi
re
sh si so
ta te ti to
uh um un up us ut
we wo
xi xu
ya ye yo
za
`.trim().split(/\\s+/);

const COMMON_WORDS = `
able about above actor acute adapt admit adopt adult after again agent agree ahead alarm album alert alike alive allow alone along alter among angel anger angle angry apart apple apply arena argue arise armed army arrow aside asset audio avoid award aware awful
bacon badge basic beach beard beast begin being below bench birth black blame blank blast blend bless blind block blood board boast bonus boost bottle brain brave bread break brick brief bring broad broke brown brush build bunch burst buyer
cabin cable camel camera camp canal candy carry catch cause chain chair chalk charm chart chase cheap check cheek chess chest chief child china choice choose chord civil claim class clean clear clerk click climb clock close cloud coach coast color count court cover craft crash cream crime crisp cross crowd crown crush curve cycle
daily dance dated dealt death debut decay delay depth devil diary digit dirty doubt dozen draft drama dream dress drink drive early earth eight elbow elder elect elite empty enemy enjoy enter entry equal error essay event every exact exist extra faith false fancy fault favor feast fence fever fiber field fifth fifty fight final first flame flash fleet flesh float flood floor focus force forth forty found frame frank fresh front fruit fully funny
giant given glass globe glory glove going grace grade grain grand grant grass great green greet grief gross group guard guess guest guide habit happy hard hardly heart heavy hello hence honor horse hotel house human humor ideal image index inner input issue ivory joint judge juice knife known label labor large later laugh layer learn least leave legal lemon level light limit linen liquid listen little local logic loose lover lucky lunch
magic major maker march match maybe medal media merit metal meter might minor model money month moral motor mount mouse mouth movie music never night noble noise north novel nurse ocean offer often olive onion onset open opera order other outer owner paint panel paper party peace phase phone photo piano piece pilot pitch place plain plane plant plate point power press price pride prime print prize proof proud prove queen quick quiet quite quote quiz radio raise range rapid ratio reach react ready reply right river robot rough round route royal rural
scale scare scene scope score sense serve seven shade shake shame shape share sharp sheet shelf shell shift shine shirt shock shoot short shown sight since skill sleep slice slide small smart smile smoke solid solve sorry sound south space spare speak speed spend spice split sport staff stage stair stake stand start state steam steel stick still stone store storm story strip study sugar suite super table taste teach team teeth thank theme there thick thing think third those three throw tight timer title today topic total touch tough tower track trade train treat trend trial tribe trick trust truth twice under union unity until upper upset urban usage usual value video visit vital voice waste watch water wheel where which while white whole woman world worry worth write wrong year young youth zebra
`.trim().split(/\\s+/);

const VERIFIED_COMMON_PLAYS = `
note tone wax ate eat tea toe ten net one won now own owe wet web bet bee been bent bone boot bore born brow buy bye cab can cap car cat cot cut den doe dog dot dry due dye ear era eve eye far fat fed fee few fit fix fog for fox fry fun gap gas get got gum gun guy had ham has hat hay hen her him hip hit hot how hug ice ink inn its jam jar jaw jet job joy key kid kit lab lad lag lap law lay led leg let lid lie lip lit lot low mad man map mat may men met mix mob mop mud mug nap new nod nor not nut oak oat odd off oil old opt our out owe owl own pad pan par pat pay pea peg pen per pet pie pig pin pit ply pod pop pot pry pub pup put rag ram ran rap rat raw ray red rid rim rip rob rod roe rot row rub rug run sad sag sap sat saw say sea see set sew she shy sin sip sir sit six ski sky sly sob son sow spa spy sum sun tab tag tan tap tar tax tea ten the tie tin tip top toy try tub tug two use van vat vet via vie vow war was way web wed wee wet who why win wit won wow yak yam yap yes yet yin you zip zoo
`.trim().split(/\\s+/);

export const SCRABBLE_WORDS = new Set([
  ...TWO_LETTER_WORDS,
  ...COMMON_WORDS,
  ...VERIFIED_COMMON_PLAYS,
  ...WORDS.map(item => item.word).filter(word => /^[a-z]{2,15}$/.test(word))
]);

export function isScrabbleWord(value) {
  return SCRABBLE_WORDS.has(String(value || '').trim().toLowerCase());
}
