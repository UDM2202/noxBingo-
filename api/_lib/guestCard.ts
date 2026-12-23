// The guest share image (/api/og/guest-win and /api/og/guest-loss): the
// player's own bingo card, drawn like the in-game card. Guest games aren't
// saved, so the card comes from the share link itself:
//   ?c=<25 numbers, row by row, dot separated, 0 for the free space>
//   &m=<marked cells as a 25-bit number in hex, row by row from bit 0>
// Anything that isn't a valid card is ignored and the card is left out.
import { createElement as h, type ReactNode } from 'react';

const NAVY = '#0B0B45';
const CYAN = '#00E5FF';
const GOLD = '#FFD700';
const LAVENDER = '#8B8BD4';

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

// The NOX seal stamped on called numbers in the game (NoxSeal.tsx).
function seal(size: number, color: string): ReactNode {
  const a = (alpha: number) => color.replace('ALPHA', String(alpha));
  return h('svg', { viewBox: '0 0 40 40', width: size, height: size, style: { position: 'absolute' } },
    h('circle', { cx: 20, cy: 20, r: 17.5, fill: 'rgba(10,10,60,0.55)' }),
    h('circle', { cx: 20, cy: 20, r: 18, fill: a(0.07), stroke: a(0.85), strokeWidth: 1.5 }),
    h('circle', { cx: 20, cy: 20, r: 14.5, fill: 'none', stroke: a(0.35), strokeWidth: 0.8, strokeDasharray: '1.5 2.2' }),
    h('path', { d: 'M20 5 L22.4 17.6 L35 20 L22.4 22.4 L20 35 L17.6 22.4 L5 20 L17.6 17.6 Z', fill: a(0.14), stroke: a(0.5), strokeWidth: 0.7, strokeLinejoin: 'round' }),
    h('path', { d: 'M9.8 9.8 L17 17 M30.2 9.8 L23 17 M9.8 30.2 L17 23 M30.2 30.2 L23 23', stroke: a(0.4), strokeWidth: 0.7, strokeLinecap: 'round' }),
  );
}

const GOLD_SEAL = 'rgba(255,215,0,ALPHA)';

function cardView(card: GuestCard, won: boolean, cell: number): ReactNode {
  const gap = Math.round(cell * 0.1);
  const line = won ? winningCells(card.marked) : new Set<number>();
  const rows: ReactNode[] = [];
  for (let r = 0; r < 5; r++) {
    const cells: ReactNode[] = [];
    for (let c = 0; c < 5; c++) {
      const i = r * 5 + c;
      const isFree = i === 12;
      const isMarked = card.marked[i];
      const onLine = line.has(i);
      const base = { width: cell, height: cell, borderRadius: Math.round(cell * 0.16), display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' as const };
      let style: Record<string, unknown> = { ...base, border: '1px solid transparent' };
      if (onLine) {
        style = { ...base, background: 'linear-gradient(180deg, rgba(255,215,0,0.38), rgba(255,215,0,0.10)), #18185c', border: '2px solid rgba(255,215,0,0.95)' };
      } else if (isFree) {
        style = { ...base, background: 'linear-gradient(180deg, rgba(255,215,0,0.22), rgba(255,215,0,0.06)), #18185c', border: '1px solid rgba(255,215,0,0.45)' };
      } else if (isMarked) {
        style = { ...base, background: 'linear-gradient(180deg, rgba(0,229,255,0.32), rgba(0,229,255,0.10)), #18185c', border: '1px solid rgba(0,229,255,0.8)' };
      }
      const label = isFree
        ? h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(cell * 0.24), color: GOLD } }, 'NOX')
        : h('div', {
            style: {
              display: 'flex', fontFamily: 'JetBrains Mono', fontWeight: 700, fontSize: Math.round(cell * 0.3),
              color: isMarked ? '#fff' : '#D1D5DB',
              
            },
          }, String(card.numbers[i]));
      cells.push(h('div', { key: i, style }, isMarked || isFree ? seal(Math.round(cell * 0.82), GOLD_SEAL) : null, label));
    }
    rows.push(h('div', { key: r, style: { display: 'flex', gap } }, ...cells));
  }

  return h('div', {
    style: {
      display: 'flex', flexDirection: 'column', padding: Math.round(cell * 0.2), borderRadius: Math.round(cell * 0.24),
      background: 'linear-gradient(145deg, rgba(26,26,94,0.97), rgba(18,18,77,0.99))',
      border: won ? '2px solid rgba(255,215,0,0.9)' : '2px solid rgba(255,255,255,0.12)',
      
    },
  },
    h('div', { style: { display: 'flex', gap, paddingBottom: Math.round(cell * 0.12), marginBottom: Math.round(cell * 0.14), borderBottom: '1px solid rgba(255,255,255,0.06)' } },
      ...['B', 'I', 'N', 'G', 'O'].map(letter =>
        h('div', { key: letter, style: { display: 'flex', width: cell, justifyContent: 'center', fontFamily: 'Inter', fontWeight: 700, fontSize: Math.round(cell * 0.26), letterSpacing: '0.05em', color: won ? GOLD : 'rgba(0,229,255,0.7)' } }, letter)),
    ),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap } }, ...rows),
  );
}

// A few fixed "stars", like the game's animated background.
const STARS: [number, number, number][] = [
  [6, 12, 3], [14, 78, 2], [31, 90, 3], [38, 8, 2], [61, 85, 2],
  [68, 15, 2], [83, 92, 2], [89, 24, 2], [93, 70, 3], [3, 55, 2], [51, 4, 2],
];

/** The whole guest share image. */
export function guestImage(outcome: 'win' | 'loss', card: GuestCard | null, compact: boolean): ReactNode {
  const won = outcome === 'win';
  // X lays its title bar over the bottom ~14% of the 1200x630 picture, so
  // there the card is a little smaller and sits higher, clear of it.
  const cell = compact ? 76 : 98;
  const gradientText = (text: string, gradient: string) =>
    h('span', { style: { backgroundImage: gradient, backgroundClip: 'text', color: 'transparent' } }, text);

  const left = h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: card ? 'flex-start' : 'center', justifyContent: 'center', flex: 1, gap: compact ? 14 : 20 } },
    h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 700, fontSize: compact ? 60 : 72, letterSpacing: '-0.03em' } },
      gradientText('NOX', 'linear-gradient(to right, #5C5C9E, #8B8BD4, #FFD700)'),
      gradientText('BINGO', 'linear-gradient(to right, #FFD700, #8B8BD4, #5C5C9E)'),
    ),
    h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: 20, letterSpacing: '0.3em', color: '#5C5C9E', textTransform: 'uppercase' } }, 'Free game'),
    h('div', {
      style: {
        display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: won ? (compact ? 104 : 116) : (compact ? 74 : 80), whiteSpace: 'nowrap',
        letterSpacing: '-0.02em', lineHeight: 1, marginTop: compact ? 6 : 12,
        color: won ? GOLD : LAVENDER, 
      },
    }, won ? 'BINGO!' : 'SO CLOSE'),
    h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: compact ? 28 : 30, color: '#fff', whiteSpace: 'nowrap' } },
      won ? 'I just won a free game.' : 'Just played a free game.'),
    h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: compact ? 26 : 28, color: LAVENDER, whiteSpace: 'nowrap' } },
      won ? 'Think you can beat me?' : 'Your turn to try.'),
    h('div', {
      style: {
        display: 'flex', marginTop: compact ? 8 : 18, fontFamily: 'Inter', fontWeight: 700, fontSize: compact ? 26 : 28, color: CYAN,
        padding: '12px 28px', borderRadius: 12, border: '1px solid rgba(0,229,255,0.45)', background: 'rgba(0,229,255,0.08)',
      },
    }, 'Play free at noxbingo.io'),
  );

  return h('div', {
    style: {
      width: '100%', height: '100%', display: 'flex', alignItems: 'center', position: 'relative',
      padding: compact ? '0 64px' : '0 72px', gap: 56,
      background: `radial-gradient(ellipse at 30% 40%, #1A1A5E 0%, ${NAVY} 70%)`,
    },
  },
    ...STARS.map(([x, y, size], i) => h('div', {
      key: 'star' + i,
      style: { position: 'absolute', left: `${y}%`, top: `${x}%`, width: size, height: size, borderRadius: size, background: 'rgba(255,255,255,0.55)' },
    })),
    left,
    card
      ? compact
        ? h('div', { style: { display: 'flex', alignSelf: 'flex-start', marginTop: 34 } }, cardView(card, won, cell))
        : cardView(card, won, cell)
      : null,
  );
}
