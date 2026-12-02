import { readFileSync } from 'node:fs';

// ENABLE (Enhanced North American Benchmark LExicon), compiled by Alan Beale
// and maintained by M. Cooper. The original ENABLE master word list is
// dedicated to the public domain; the authors request attribution.
// Source: https://github.com/dolph/dictionary/blob/master/enable1.txt
//
// Load once at module initialization. The game performs local Set lookups only;
// no network calls or Hangman vocabulary dependency are involved.
const ENABLE_WORDS = new Set(
  readFileSync(new URL('./enable1.txt', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .map(word => word.trim().toLowerCase())
    .filter(word => /^[a-z]{2,15}$/.test(word))
);

const SUPPLEMENTAL_WORDS = `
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
re sh si so
ta te ti to
uh um un up us ut
we wo
xi xu
ya ye yo
za
`.trim().split(/\s+/);

export const SCRABBLE_WORDS = new Set([...ENABLE_WORDS, ...SUPPLEMENTAL_WORDS]);

export function isScrabbleWord(value) {
  return SCRABBLE_WORDS.has(String(value || '').trim().toLowerCase());
}

export const SCRABBLE_DICTIONARY_SIZE = SCRABBLE_WORDS.size;
