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

  const frames = {
    Sex: `That ${word} work for room — ${base}, no soft English`,
    Acts: `Wetin people dey call ${word}: ${base}`,
    Positions: `How body go arrange for ${word} — ${base}`,
    Response: `Wetin body dey do: ${word}. ${base}`,
    Anatomy: `Body part people dey mind — ${word}. ${base}`,
    Play: `Play wey dey hot: ${word}. ${base}`,
    Relationships: `Relationship yawa around ${word}: ${base}`,
    Risk: `Risk wey fit expose you — ${word}. ${base}`,
    Digital: `Phone/gist risk for ${word}: ${base}`,
    Places: `Where e dey happen — ${word}. ${base}`,
    Style: `How person dey show — ${word}. ${base}`,
    Slang: `Street talk: ${word}. ${base}`,
    Safety: `Safer move around ${word}: ${base}`,
    Timing: `Timing for ${word}: ${base}`,
    Desire: `Body dey ask for ${word}: ${base}`,
    Attraction: `Attraction wey ${word} carry: ${base}`,
    Marks: `Mark wey go show — ${word}. ${base}`,
    Intimacy: `Close body work — ${word}. ${base}`,
    Aftercare: `After the act — ${word}: ${base}`,
    Boundaries: `Boundary talk on ${word}: ${base}`,
    Group: `More than two people — ${word}: ${base}`,
    Toys: `Tool for the act — ${word}: ${base}`,
    Kink: `Heavy preference people dey hide — ${word}: ${base}`,
    Dynamics: `Who dey control the vibe — ${word}: ${base}`,
  };

  const hint = (frames[cat] || `Naija bedroom/street gist for ${word}: ${base}`).slice(0, 160);
  const synonymHint = entry.synonymHint && entry.synonymHint.trim()
    ? (/dey |wey |naija|street|gist|abeg/i.test(entry.synonymHint)
        ? entry.synonymHint
        : `Street meaning: ${entry.synonymHint}`)
    : `People dey call am ${word}`;

  const extras = (entry.extraHints || []).length
    ? entry.extraHints.map((h, i) => {
        const t = String(h || '').trim();
        if (!t) return i === 0 ? 'Common for Naija night gist.' : 'No soft talk.';
        if (/dey |wey |naija|street|gist|abeg|sha /i.test(t)) return t;
        return i === 0 ? `${t} — people dey do am.` : `${t} Sha know yourself.`;
      })
    : ['People dey hide this one for gist.', 'No soft English for this one.'];

  return {
    ...entry,
    hint,
    synonymHint,
    extraHints: extras.slice(0, 4)
  };
}
