// Reading the bingo card from a share link (the picture is drawn in
// paidCard.ts). Guest games aren't saved, so the card comes from the link:
//   ?c=<25 numbers, row by row, dot separated, 0 for the free space>
//   &m=<marked cells as a 25-bit number in hex, row by row from bit 0>
// Anything that isn't a valid card is ignored and the card is left out.

export type GuestCard = { numbers: number[]; marked: boolean[] };

/** Reads and checks the card from the share link. Null if it isn't a real card. */
/**
 * Guest share ids that carry the card in the path, with no query string
 * (X shows pictures for plain paths like the paid ones):
 * guest-<win|loss>-<25 numbers joined by dots>-<hex mask>[-x][.png]
 */
const GUEST_PATH_ID = /^guest-(win|loss)-(\d{1,2}(?:\.\d{1,2}){24})-([0-9a-f]{1,7})(-x)?(?:\.png)?$/i;

export function parseGuestPathId(id: string): { outcome: 'win' | 'loss'; c: string; m: string; compact: boolean; base: string } | null {
  const match = GUEST_PATH_ID.exec(id);
  if (!match) return null;
  const outcome = match[1].toLowerCase() === 'win' ? 'win' : 'loss';
  return { outcome, c: match[2], m: match[3].toLowerCase(), compact: !!match[4], base: `guest-${outcome}-${match[2]}-${match[3].toLowerCase()}` };
}

export function guestCardFromRequest(req: Request): GuestCard | null {
  const url = new URL(req.url);
  const params = url.searchParams;
  const fromPath = parseGuestPathId(params.get('id') || url.pathname.split('/').filter(Boolean).pop() || '');
  return parseCard(fromPath?.c ?? params.get('c') ?? '', fromPath?.m ?? params.get('m') ?? '');
}

/** A card from its 25 dot-separated numbers and hex mask of called cells. Null if it isn't a real card. */
export function parseCard(c: string, m: string): GuestCard | null {
  if (!/^\d{1,2}(\.\d{1,2}){24}$/.test(c) || !/^[0-9a-f]{1,7}$/i.test(m)) return null;
  const numbers = c.split('.').map(Number);
  const seen = new Set<number>();
  for (let i = 0; i < 25; i++) {
    const n = numbers[i];
    if (i === 12) {
      if (n !== 0) return null;
      continue;
    }
    // Column B is 1-15, I 16-30, N 31-45, G 46-60, O 61-75.
    const col = i % 5;
    if (n < col * 15 + 1 || n > col * 15 + 15 || seen.has(n)) return null;
    seen.add(n);
  }
  const mask = parseInt(m, 16);
  const marked = numbers.map((_, i) => i === 12 || ((mask >> i) & 1) === 1);
  return { numbers, marked };
}

/** Cells (row * 5 + col) on completed rows and columns. */
export function winningCells(marked: boolean[]): Set<number> {
  const cells = new Set<number>();
  for (let i = 0; i < 5; i++) {
    const row = [0, 1, 2, 3, 4].map(j => i * 5 + j);
    const col = [0, 1, 2, 3, 4].map(j => j * 5 + i);
    if (row.every(k => marked[k])) row.forEach(k => cells.add(k));
    if (col.every(k => marked[k])) col.forEach(k => cells.add(k));
  }
  return cells;
}
