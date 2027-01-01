// Splits a comma-separated artist credit ("Drake, 21 Savage") into individual artists.
// Some artist names contain a comma themselves, so those are kept whole and given one spelling.
const NAMES_WITH_COMMAS: [RegExp, string][] = [
  [/^tyler,\s*the creator(?=\s*(?:,|$))/i, 'Tyler, The Creator'],
];

export function splitArtistCredit(credit: string | null | undefined): string[] {
  const artists: string[] = [];
  let rest = (credit ?? '').trim();
  while (rest) {
    const known = NAMES_WITH_COMMAS.find(([pattern]) => pattern.test(rest));
    const raw = known ? rest.match(known[0])![0] : rest.split(',')[0];
    const name = known ? known[1] : raw.trim();
    if (name) artists.push(name);
    rest = rest.slice(raw.length).replace(/^\s*,\s*/, '').trim();
  }
  return artists;
}
