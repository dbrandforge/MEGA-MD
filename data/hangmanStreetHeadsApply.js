/**
 * Rebuild difficulty pools so >=80% of answer WORDS are pure Naija/street headwords.
 */
const NAIJA_HEAD = /yansh|toto|opueh|gbola|gbim|kolo|pepper|toast|smash|runs|soft|owambe|hostel|campus|danfo|okada|areaboy|agbero|gele|sachet|nepa|short|side|correct|wrong|gen|parlour|aso|gist|yawa|package|form|nudes|view|stealth|waist|bunk|porter|naija|street|area|local|lagos|work|play|sex|night|talk|move|risk|heat|link|game|mode|time|room|body|act|vibe|flow|zone|spot|plan|run|hit|hard|soft|loud|quiet|fast|slow|deep|wet|hot|raw|full|real|true|stroke|moan|cum|doggy|booty|hotel|couch|grind|thrust|kiss|bite|lick|suck|slap|choke|thigh|neck|chest|lips|inbox|slide|status|block|rebook|meet|charge|arrange|main|ex|pull|finish|face|mouth|back|ride|cow|spoon|stand|leg|mark|hair|head|spit|hand|finger|oral|squirt|spot|quick|long|bed|jealous|fit|hip|look|number|phone|shake|sweat|beg|name|morning|dirty|dare|affair|park|flat|office|church|cousin|family|table|event|rain|jollof|drunk|vip|club|bus|broad|mosque|mirror|strip|tease|edge|stamina|neighbour|cctv|record|parent|location|latex|tonight|midnight|ghost|sugar|party|first|tit|foot|push|grip|pace|depth|bush|airbnb|bath|creampie|backshot|markneck|situationship|lightsoff|torch|inverter|power|driver|admin|screenshot|legshake|voice|runsqueen|roof|balcony|window|swallow|handjob|wetness|spoon|lap|bare|test|read|session|wedding|porter|gen|after|side|main|runs|opueh|cream|exhook|round|messy|cam|bone|beat|kill|fire|melon|mango|pure|fan|thick|cruise|sharp|flow|finegyal|sharpguy|gbolahard|opuehloud|pepperdem|runsmoney|correctstroke|wrongstroke|naijastroke|streetform|yanshtarget|tototalk|opuehfest|gbolafest|kolomode|pepperwalk|toastline|smashplan/i;

export function isNaijaHead(word) {
  return NAIJA_HEAD.test(String(word || ''));
}

export function applyStreetHeads(by, STREET_HEADS, SOUND_ALIKES) {
  const headPool = { easy: [], normal: [], hard: [], extreme: [] };
  for (const row of STREET_HEADS) {
    const [word, category, hint, synonymHint, e1, e2, difficulty] = row;
    const key = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!key || key.length < 3 || !headPool[difficulty]) continue;
    headPool[difficulty].push({
      word: key,
      category,
      hint,
      synonymHint,
      soundAlikeHint: SOUND_ALIKES[key] || null,
      extraHints: [e1, e2].filter(Boolean),
      difficulty
    });
  }
  const globalUsed = new Set();
  for (const grade of Object.keys(by)) {
    const existing = by[grade];
    const keepStreet = [];
    const generic = [];
    for (const entry of existing) {
      if (globalUsed.has(entry.word)) continue;
      if (isNaijaHead(entry.word)) {
        keepStreet.push(entry);
        globalUsed.add(entry.word);
      } else {
        generic.push(entry);
      }
    }
    for (const h of headPool[grade] || []) {
      if (globalUsed.has(h.word)) continue;
      keepStreet.push(h);
      globalUsed.add(h.word);
    }
    const target = Math.max(existing.length, keepStreet.length);
    const needStreet = Math.ceil(target * 0.8);
    const maxGeneric = Math.max(0, Math.min(generic.length, target - Math.min(keepStreet.length, needStreet)));
    const keptGeneric = [];
    for (const g of generic) {
      if (keptGeneric.length >= maxGeneric) break;
      if (globalUsed.has(g.word)) continue;
      keptGeneric.push(g);
      globalUsed.add(g.word);
    }
    for (const g2 of Object.keys(headPool)) {
      if (keepStreet.length >= needStreet) break;
      for (const h of headPool[g2]) {
        if (globalUsed.has(h.word)) continue;
        keepStreet.push({ ...h, difficulty: grade });
        globalUsed.add(h.word);
        if (keepStreet.length >= needStreet) break;
      }
    }
    by[grade] = [...keepStreet, ...keptGeneric];
  }
  return by;
}
