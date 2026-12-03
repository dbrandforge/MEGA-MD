/** Expanded street signal: lexical street + Naija discourse in text */
export const STREET_SIGNAL = /yansh|toto|opueh|gbola|gbim|kolo|pepper|toast|smash|form\b|fine\b|runs|softlife|owambe|hostel|campus|generator|danfo|okada|areaboy|agbero|gele|sachet|nepa|lightsoff|shorttime|sidechick|correctguy|wrongchat|stealth|naija|jollof|yawa|gist|package|hostelgate|danfogrind|statusblunder|creampie|backshot|headgame|pullout|rawsex|wallfuck|pronebone|doggystyle|slapass|markneck|stealthing|powerfail|legshake|voicecrack|gbolafest|pepperdem|familyparlour|adminseen|driverboot|hotelstaff|fastingsex|situationship|fulltime|mouthwork|strokegame|dirtyreply|voicemoan|exsex|waistwork|chokehold|rideshare|rooftop|balcony|windowsex|swallow|ghosting|midnight|moaning|allnight|tonight|handjob|wetness|spooning|lapfuck|bareass|jealoussex|wrongguy|inverter|torchphone|testday|screenshot|readreceipt|standingdog|oneminute|sessionking|familyhouse|weddingtempt|exowambe|adminleak|waistbeads|porternight|bunkmate|genshut|afterowambe|sidephone|mainrage|runsqueen|opuehhard|mouthfuck|creampied|exhookup|roundthree|messyoral|camgirl|bone\b|beat\b|kill\b|waist|wet\b|moan|stroke|ride\b|behind|doggy|booty|hotel|loud|couch|strip|thunder|fire\b|melons|mango|purewater|fanroom|charge|arrange|park\b|thick|cruise|inbox|yawa|gist|sharp|flow|package|dey |wey |abeg|sha |naija|lagos|gen |nepa|owambe|for gist|for room|for night|for body|no soft|street talk|local talk|naija people|people dey|body dey|e dey|wetin|abeg|joor|oya|kai|chai/i;

export function entryHasStreetSignal(entry) {
  const blob = [entry.word, entry.hint, entry.synonymHint, ...(entry.extraHints || [])].join(' ');
  return STREET_SIGNAL.test(blob);
}

/** Force Naija-street register on hint text while keeping meaning. */
export function streetifyEntry(entry) {
  if (entryHasStreetSignal(entry)) return entry;

  const word = entry.word;
  const cat = String(entry.category || 'Play');
  const base = String(entry.hint || word).replace(/\.$/, '');

  const compact = value => String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  const safeBase = compact(base).includes(word)
    ? 'A clue connected to the category without naming the answer.'
    : base;
  const frames = {
    Sex: `That bedroom activity — ${safeBase}`,
    Acts: `Wetin people dey call this action: ${safeBase}`,
    Positions: `How body go arrange: ${safeBase}`,
    Response: `Wetin body dey do: ${safeBase}`,
    Anatomy: `Body part people dey mind: ${safeBase}`,
    Play: `Play wey dey hot: ${safeBase}`,
    Relationships: `Relationship yawa: ${safeBase}`,
    Risk: `Risk wey fit expose you: ${safeBase}`,
    Digital: `Phone/gist risk: ${safeBase}`,
    Places: `Where e dey happen: ${safeBase}`,
    Style: `How person dey show: ${safeBase}`,
    Slang: `Street talk: ${safeBase}`,
    Safety: `Safer move: ${safeBase}`,
    Timing: `Timing for the act: ${safeBase}`,
    Desire: `Body dey ask for am: ${safeBase}`,
    Attraction: `Attraction clue: ${safeBase}`,
    Marks: `Mark wey go show: ${safeBase}`,
    Intimacy: `Close body work: ${safeBase}`,
    Aftercare: `After the act: ${safeBase}`,
    Boundaries: `Boundary talk: ${safeBase}`,
    Group: `More than two people: ${safeBase}`,
    Toys: `Tool for the act: ${safeBase}`,
    Kink: `Heavy preference people dey hide: ${safeBase}`,
    Dynamics: `Who dey control the vibe: ${safeBase}`,
  };

  const hint = (frames[cat] || `Naija bedroom/street gist: ${safeBase}`).slice(0, 160);
  const rawSynonym = entry.synonymHint && entry.synonymHint.trim()
    ? (/dey |wey |naija|street|gist|abeg/i.test(entry.synonymHint)
        ? entry.synonymHint
        : `Street meaning: ${entry.synonymHint}`)
    : 'A related term in the same category.';
  const synonymHint = compact(rawSynonym).includes(word)
    ? 'A related term in the same category.'
    : rawSynonym;

  const extras = (entry.extraHints || []).length
    ? entry.extraHints.map((h, i) => {
        const t = String(h || '').trim();
        const candidate = !t ? (i === 0 ? 'Common for Naija night gist.' : 'No soft talk.')
          : (/dey |wey |naija|street|gist|abeg|sha /i.test(t) ? t
            : (i === 0 ? `${t} — people dey do am.` : `${t} Sha know yourself.`));
        return compact(candidate).includes(word)
          ? (i === 0 ? 'A clue connected to the category.' : 'Another clue in the same category.')
          : candidate;
      })
    : ['People dey hide this one for gist.', 'No soft English for this one.'];
  return {
    ...entry,
    hint,
    synonymHint,
    extraHints: extras.slice(0, 4)
  };
}
