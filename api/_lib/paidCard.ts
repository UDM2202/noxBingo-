// The paid game share picture: the player's name, what they won or lost,
// any jackpot / NOX bonus, and their bingo card. 1200x800 for Farcaster,
// 1200x630 (compact) for X.
import { createElement as h, type ReactNode } from 'react';
import { type GuestCard, parseCard, winningCells } from './guestCard.js';
import { formatOren } from './shareResult.js';

const CYAN = '#00E5FF';
const GOLD = '#FFD700';
const SOFT = '#C9C9F2';
const NAVY_TEXT = '#0B0B45';

/**
 * Paid share ids: <10 character result id>[-<25 numbers>-<hex mask>][-x][.png].
 * The card part is optional (older links have none).
 */
const PAID_PATH_ID = /^([A-Za-z0-9]{10})(?:-(\d{1,2}(?:\.\d{1,2}){24})-([0-9a-f]{1,7}))?(-x)?(?:\.png)?$/i;

export type PaidPathId = { id: string; card: GuestCard | null; compact: boolean; base: string };

export function parsePaidPathId(raw: string): PaidPathId | null {
  const match = PAID_PATH_ID.exec(raw);
  if (!match) return null;
  const card = match[2] && match[3] ? parseCard(match[2], match[3].toLowerCase()) : null;
  const base = card ? `${match[1]}-${match[2]}-${match[3].toLowerCase()}` : match[1];
  return { id: match[1], card, compact: !!match[4], base };
}

export type PaidResult = {
  outcome: 'win' | 'loss';
  amountOren: number;
  jackpotOren: number;
  noxBonus: number;
  name: string | null;
  // Farcaster names (@handle) are shown in cyan, typed names in white.
  farcasterName: boolean;
  // Free (guest) games: a word in place of the amount, e.g. BINGO!
  headline?: { label: string; big: string; size: number };
  buttonText?: string;
};

// 🎰, drawn from the Twemoji graphic (CC-BY 4.0, Twitter / jdecked,
// https://github.com/jdecked/twemoji), embedded so nothing is fetched.
const SLOT_MACHINE = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNiAzNiI+PHBhdGggZmlsbD0iIzMxMzczRCIgZD0iTTM2IDI3YzAgMi4yMDktMS43OTEgNC00IDRINGMtMi4yMDkgMC00LTEuNzkxLTQtNFY5YzAtMi4yMDkgMS43OTEtNCA0LTRoMjhjMi4yMDkgMCA0IDEuNzkxIDQgNHYxOHoiLz48cGF0aCBmaWxsPSIjQ0NENkREIiBkPSJNMTEgMjRjMCAyLjIwOS0uNzkxIDMtMyAzSDRjLTIuMjA5IDAtMy0uNzkxLTMtM1YxMmMwLTIuMjA5Ljc5MS0zIDMtM2g0YzIuMjA5IDAgMyAuNzkxIDMgM3YxMnptMTIgMGMwIDIuMjA5LS43OTEgMy0zIDNoLTRjLTIuMjA5IDAtMy0uNzkxLTMtM1YxMmMwLTIuMjA5Ljc5MS0zIDMtM2g0YzIuMjA5IDAgMyAuNzkxIDMgM3YxMnptMTIgMGMwIDIuMjA5LS43OTEgMy0zIDNoLTRjLTIuMjA5IDAtMy0uNzkxLTMtM1YxMmMwLTIuMjA5Ljc5MS0zIDMtM2g0YzIuMjA5IDAgMyAuNzkxIDMgM3YxMnoiLz48cGF0aCBmaWxsPSIjRTFFOEVEIiBkPSJNMSAxM2gxMHYxMEgxem0xMiAwaDEwdjEwSDEzem0xMiAwaDEwdjEwSDI1eiIvPjxwYXRoIGZpbGw9IiNCRTE5MzEiIGQ9Ik0zMC43OTUgMTUuNjg1aC0yLjgxNmMtLjU5NCAwLS44MTMtLjM4NS0uODEzLS43NTkgMC0uMzg1LjIwOS0uNzU5LjgxMy0uNzU5aDMuOTgzYy41NjEgMCAuNzkyLjUwNi43OTIuNzkyIDAgLjIyLS4xMjEuNDUxLS4yNTMuNzI2bC0yLjcyOSA1LjU0NWMtLjMwOC42MTUtLjQyOS44MzYtLjkyNS44MzYtLjYwNCAwLS45MTItLjQ2My0uOTEyLS43ODEgMC0uMTMzLjAzMy0uMjMyLjEwOS0uMzg1bDIuNzUxLTUuMjE1em0tMTIgMGgtMi44MTZjLS41OTQgMC0uODE0LS4zODUtLjgxNC0uNzU5IDAtLjM4NS4yMDktLjc1OS44MTQtLjc1OWgzLjk4M2MuNTYxIDAgLjc5Mi41MDYuNzkyLjc5MiAwIC4yMi0uMTIxLjQ1MS0uMjUzLjcyNmwtMi43MjkgNS41NDVjLS4zMDguNjE1LS40MjkuODM2LS45MjQuODM2LS42MDUgMC0uOTEzLS40NjMtLjkxMy0uNzgxIDAtLjEzMy4wMzMtLjIzMi4xMS0uMzg1bDIuNzUtNS4yMTV6bS0xMiAwSDMuOTc5Yy0uNTk0IDAtLjgxNC0uMzg1LS44MTQtLjc1OSAwLS4zODUuMjA5LS43NTkuODE0LS43NTloMy45ODNjLjU2MSAwIC43OTIuNTA2Ljc5Mi43OTIgMCAuMjItLjEyMS40NTEtLjI1My43MjZMNS43NzIgMjEuMjNjLS4zMDguNjE1LS40MjkuODM2LS45MjQuODM2LS42MDUgMC0uOTEzLS40NjMtLjkxMy0uNzgxIDAtLjEzMy4wMzMtLjIzMi4xMS0uMzg1bDIuNzUtNS4yMTV6Ii8+PHBhdGggZmlsbD0iIzkyNjZDQyIgZD0iTTMuMDYxIDljLS4wNC4xNjItLjA2MS4zMjktLjA2MS41QzMgMTAuODgxIDQuMzQzIDEyIDYgMTJzMy0xLjExOSAzLTIuNWMwLS4xNzEtLjAyMS0uMzM4LS4wNjEtLjVIMy4wNjF6bTEyIDBjLS4wNC4xNjItLjA2MS4zMjktLjA2MS41IDAgMS4zODEgMS4zNDMgMi41IDMgMi41IDEuNjU2IDAgMy0xLjExOSAzLTIuNSAwLS4xNzEtLjAyMS0uMzM4LS4wNi0uNWgtNS44Nzl6TTI3LjA2IDljLS4wMzkuMTYyLS4wNi4zMjktLjA2LjUgMCAxLjM4MSAxLjM0NCAyLjUgMyAyLjVzMy0xLjExOSAzLTIuNWMwLS4xNzEtLjAyMS0uMzM4LS4wNjEtLjVIMjcuMDZ6Ii8+PHBhdGggZmlsbD0iI0Y0OTAwQyIgZD0iTTguODE2IDI3Yy4xMTItLjE1Ny4xODQtLjMyNC4xODQtLjUgMC0uODI4LTEuMzQzLTEuNS0zLTEuNXMtMyAuNjcyLTMgMS41YzAgLjE3Ni4wNzIuMzQzLjE4NC41aDUuNjMyem0xMiAwYy4xMTItLjE1Ny4xODQtLjMyNC4xODQtLjUgMC0uODI4LTEuMzQ0LTEuNS0zLTEuNS0xLjY1NyAwLTMgLjY3Mi0zIDEuNSAwIC4xNzYuMDcyLjM0My4xODQuNWg1LjYzMnptMTIgMGMuMTEyLS4xNTcuMTg0LS4zMjQuMTg0LS41IDAtLjgyOC0xLjM0NC0xLjUtMy0xLjVzLTMgLjY3Mi0zIDEuNWMwIC4xNzYuMDcyLjM0My4xODQuNWg1LjYzMnoiLz48L3N2Zz4=';

// The four-pointed star in front of the NOX bonus.
function sparkle(size: number, color: string): ReactNode {
  return h('svg', { viewBox: '0 0 20 20', width: size, height: size },
    h('path', { d: 'M10 0 C11 6 14 9 20 10 C14 11 11 14 10 20 C9 14 6 11 0 10 C6 9 9 6 10 0 Z', fill: color }));
}

function logo(scale: number): ReactNode {
  const d = Math.round(54 * scale);
  return h('div', { style: { display: 'flex', alignItems: 'center', gap: Math.round(18 * scale) } },
    h('div', {
      style: {
        display: 'flex', width: d, height: d, borderRadius: d, alignItems: 'center', justifyContent: 'center',
        background: 'radial-gradient(circle at 50% 40%, #1E1E6E 0%, #0B0B45 75%)',
        border: `2px solid rgba(0,229,255,0.75)`, boxShadow: '0 0 18px rgba(0,229,255,0.45)',
        fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(28 * scale), color: GOLD,
      },
    }, 'N'),
    h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(30 * scale), letterSpacing: '0.2em' } },
      h('span', { style: { color: '#FFFFFF' } }, 'NOX'),
      h('span', { style: { color: CYAN } }, 'BINGO')),
  );
}

function solanaPill(scale: number): ReactNode {
  return h('div', {
    style: {
      display: 'flex', alignItems: 'center', padding: `${Math.round(9 * scale)}px ${Math.round(22 * scale)}px`, borderRadius: 999,
      border: '1.5px solid rgba(139,139,212,0.45)', background: 'rgba(255,255,255,0.03)',
      fontFamily: 'Inter', fontWeight: 700, fontSize: Math.round(17 * scale), letterSpacing: '0.12em', color: '#A9A9E0',
    },
  }, 'ON SOLANA');
}

function cardView(card: GuestCard, won: boolean, cell: number): ReactNode {
  const gap = Math.round(cell * 0.13);
  const line = won ? winningCells(card.marked) : new Set<number>();
  const radius = Math.round(cell * 0.17);
  const rows: ReactNode[] = [];
  for (let r = 0; r < 5; r++) {
    const cells: ReactNode[] = [];
    for (let c = 0; c < 5; c++) {
      const i = r * 5 + c;
      const isFree = i === 12;
      const called = card.marked[i];
      const onLine = line.has(i);
      const base = { width: cell, height: cell, borderRadius: radius, display: 'flex', alignItems: 'center', justifyContent: 'center' };
      let style: Record<string, unknown>;
      let color = '#A6A6D8';
      if (onLine && !isFree) {
        style = { ...base, background: 'linear-gradient(180deg, #FFE36B 0%, #FFC21A 100%)', border: '1.5px solid #FFE58A', boxShadow: '0 0 16px rgba(255,200,0,0.55)' };
        color = '#2A1E00';
      } else if (isFree) {
        style = { ...base, background: '#17130A', border: `2px solid rgba(255,215,0,0.85)`, boxShadow: '0 0 10px rgba(255,215,0,0.25)' };
      } else if (called) {
        style = won
          ? { ...base, background: '#0F2A66', border: '1.5px solid rgba(0,229,255,0.75)' }
          : { ...base, background: '#2A2A6E', border: '1.5px solid rgba(190,190,255,0.55)' };
        color = '#FFFFFF';
      } else {
        style = { ...base, background: 'rgba(255,255,255,0.06)', border: '1.5px solid rgba(255,255,255,0.04)' };
      }
      const label = isFree
        ? h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 700, fontSize: Math.round(cell * 0.24), color: GOLD } }, 'NOX')
        : h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 700, fontSize: Math.round(cell * 0.38), color } }, String(card.numbers[i]));
      cells.push(h('div', { key: i, style }, label));
    }
    rows.push(h('div', { key: r, style: { display: 'flex', gap } }, ...cells));
  }

  return h('div', {
    style: {
      display: 'flex', flexDirection: 'column', padding: Math.round(cell * 0.24), borderRadius: Math.round(cell * 0.32),
      background: 'linear-gradient(160deg, rgba(40,40,120,0.92), rgba(22,22,85,0.95))',
      border: '1.5px solid rgba(0,229,255,0.35)', boxShadow: '0 0 40px rgba(0,229,255,0.18)',
      transform: 'rotate(3deg)',
    },
  },
    h('div', { style: { display: 'flex', gap, marginBottom: Math.round(cell * 0.14) } },
      ...['B', 'I', 'N', 'G', 'O'].map(letter =>
        h('div', { key: letter, style: { display: 'flex', width: cell, justifyContent: 'center', fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(cell * 0.3), color: CYAN } }, letter)),
    ),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap } }, ...rows),
  );
}

const STARS: [number, number, number][] = [
  [5, 20, 2], [8, 47, 2], [12, 63, 3], [4, 80, 2], [18, 93, 2], [27, 5, 2], [33, 55, 2],
  [46, 42, 2], [55, 3, 3], [62, 58, 2], [74, 38, 2], [83, 12, 2], [88, 67, 2], [93, 49, 2], [70, 97, 2], [40, 98, 2],
];

/** The whole paid share picture. */
export function paidImage(result: PaidResult, card: GuestCard | null, compact: boolean): ReactNode {
  const won = result.outcome === 'win';
  const W = 1200;
  const H = compact ? 630 : 800;
  const scale = compact ? 0.92 : 1;
  const pad = compact ? 60 : 64;
  const amountColor = won ? GOLD : SOFT;
  const amountGlow = won ? '0 0 36px rgba(255,215,0,0.45)' : '0 0 30px rgba(180,180,255,0.25)';
  const bigSize = compact ? 124 : 150;

  const badges: ReactNode[] = [];
  const badgeFont = Math.round(21 * scale);
  const badgePad = `${Math.round(11 * scale)}px ${Math.round(20 * scale)}px`;
  if (won && result.jackpotOren > 0) {
    badges.push(h('div', {
      key: 'jackpot',
      style: {
        display: 'flex', alignItems: 'center', gap: 10, padding: badgePad, borderRadius: 12,
        background: 'linear-gradient(180deg, #FFE36B 0%, #FFC21A 100%)', boxShadow: '0 0 20px rgba(255,200,0,0.4)',
        fontFamily: 'Inter', fontWeight: 800, fontSize: badgeFont, color: '#2A1E00', letterSpacing: '0.02em',
      },
    }, h('img', { src: SLOT_MACHINE, width: Math.round(badgeFont * 1.15), height: Math.round(badgeFont * 1.15) }), `+${formatOren(result.jackpotOren)} OREN JACKPOT`));
  }
  if (result.noxBonus > 0) {
    badges.push(h('div', {
      key: 'nox',
      style: {
        display: 'flex', alignItems: 'center', gap: 10, padding: badgePad, borderRadius: 12,
        border: '1.5px solid rgba(0,229,255,0.55)', background: 'rgba(0,229,255,0.08)',
        fontFamily: 'Inter', fontWeight: 800, fontSize: badgeFont, color: CYAN, letterSpacing: '0.02em',
      },
    }, sparkle(Math.round(badgeFont * 0.8), CYAN), `+${formatOren(result.noxBonus)} NOX BONUS`));
  }

  const amount = result.headline?.big ?? formatOren(result.amountOren);
  const bigFont = result.headline ? Math.round(result.headline.size * (compact ? 0.83 : 1)) : bigSize;
  const left = h('div', {
    style: {
      position: 'absolute', left: pad, top: (compact ? 140 : 205) + (result.name ? 0 : compact ? 36 : 56), display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
    },
  },
    result.name
      ? h('div', {
          style: { display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(48 * scale), color: result.farcasterName ? CYAN : '#FFFFFF' },
        }, result.name)
      : null,
    h('div', {
      style: { display: 'flex', marginTop: Math.round(10 * scale), fontFamily: 'Inter', fontWeight: 700, fontSize: Math.round(21 * scale), letterSpacing: '0.22em', color: '#9A9AD6' },
    }, result.headline?.label ?? (won ? 'JUST WON' : 'PLAYED AND LOST')),
    h('div', { style: { display: 'flex', alignItems: 'baseline', marginTop: compact ? -6 : -10 } },
      h('div', { style: { display: 'flex', fontFamily: 'Inter', fontWeight: 800, fontSize: bigFont, letterSpacing: '-0.04em', color: amountColor, textShadow: amountGlow, lineHeight: 1.1 } }, amount),
      result.headline
        ? null
        : h('div', { style: { display: 'flex', marginLeft: 12, fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(bigSize * 0.4), color: amountColor, textShadow: amountGlow } }, 'OREN'),
    ),
    badges.length > 0
      ? h('div', { style: { display: 'flex', gap: 14, marginTop: compact ? 8 : 18 } }, ...badges)
      : null,
  );

  const cell = compact ? 52 : 64;
  const cardBlock = card
    ? h('div', { style: { position: 'absolute', right: compact ? 58 : 50, top: compact ? 92 : 150, display: 'flex' } }, cardView(card, won, cell))
    : null;

  const bottomY = compact ? 46 : 62;
  return h('div', {
    style: { width: W, height: H, display: 'flex', position: 'relative', background: '#0D0D4F', overflow: 'hidden' },
  },
    // Background glow: brighter top centre, purple bottom left.
    h('div', { style: { position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex', background: 'radial-gradient(ellipse at 55% 25%, #1D1D72 0%, rgba(13,13,79,0) 65%)' } }),
    h('div', { style: { position: 'absolute', left: 0, top: 0, width: W, height: H, display: 'flex', background: 'radial-gradient(ellipse at 0% 100%, rgba(70,40,150,0.55) 0%, rgba(13,13,79,0) 45%)' } }),
    ...STARS.map(([y, x, size], i) => h('div', {
      key: 'star' + i,
      style: { position: 'absolute', left: `${x}%`, top: `${y}%`, width: size, height: size, borderRadius: size, background: 'rgba(255,255,255,0.6)' },
    })),
    h('div', { style: { position: 'absolute', left: pad, top: compact ? 44 : 60, display: 'flex' } }, logo(scale)),
    h('div', { style: { position: 'absolute', right: pad, top: compact ? 48 : 66, display: 'flex' } }, solanaPill(scale)),
    left,
    cardBlock,
    h('div', {
      style: { position: 'absolute', left: pad, bottom: bottomY + Math.round(14 * scale), display: 'flex', fontFamily: 'Inter', fontWeight: 600, fontSize: Math.round(25 * scale), color: SOFT },
    }, won ? 'Think you can beat that?' : 'Your turn to try.'),
    h('div', {
      style: {
        position: 'absolute', right: pad, bottom: bottomY, display: 'flex', alignItems: 'center',
        padding: `${Math.round(16 * scale)}px ${Math.round(28 * scale)}px`, borderRadius: 14,
        background: CYAN, boxShadow: '0 0 28px rgba(0,229,255,0.5)',
        fontFamily: 'Inter', fontWeight: 800, fontSize: Math.round(25 * scale), color: NAVY_TEXT,
      },
    }, result.buttonText ?? 'Play at noxbingo.io'),
  );
}

/** The free (guest) game share picture, in the same design. */
export function guestImage(outcome: 'win' | 'loss', card: GuestCard | null, compact: boolean): ReactNode {
  const won = outcome === 'win';
  return paidImage({
    outcome,
    amountOren: 0,
    jackpotOren: 0,
    noxBonus: 0,
    name: null,
    farcasterName: false,
    headline: won
      ? { label: 'WON A FREE GAME', big: 'BINGO!', size: 150 }
      : { label: 'PLAYED A FREE GAME', big: 'SO CLOSE', size: 112 },
    buttonText: 'Play free at noxbingo.io',
  }, card, compact);
}
