// /api/pc/<result id>[-<numbers>-<mask>][-x].png: the paid game share
// picture (see _lib/paidCard.ts). "-x" gives the 1200x630 size X uses.
// Plain .png paths with no query string, which X shows reliably.
import type { ReactElement } from 'react';
import { ImageResponse } from '@vercel/og';
import { paidImage, parsePaidPathId } from '../_lib/paidCard.js';
import { guestFonts } from '../_lib/guestFonts.js';
import { displayName, fetchShareRow } from '../_lib/shareResult.js';

const CACHE = 'public, immutable, no-transform, max-age=86400';

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const parsed = parsePaidPathId(url.searchParams.get('id') || url.pathname.split('/').filter(Boolean).pop() || '');
  const row = parsed ? await fetchShareRow(parsed.id) : null;
  if (!parsed || !row) {
    // Unknown result: the generic "Play NoxBingo" card.
    return Response.redirect(new URL('/api/og/generic' + (parsed?.compact ? '?format=x' : ''), url.origin), 302);
  }
  const name = displayName(row);
  const image = paidImage(
    {
      outcome: row.outcome,
      amountOren: row.amount_oren,
      jackpotOren: row.jackpot_oren,
      noxBonus: row.nox_bonus,
      name,
      farcasterName: row.name_source === 'farcaster',
    },
    parsed.card,
    parsed.compact,
  );
  return new ImageResponse(image as ReactElement, {
    width: 1200,
    height: parsed.compact ? 630 : 800,
    fonts: guestFonts(),
    headers: { 'Cache-Control': CACHE },
  });
}

// Link-preview crawlers may check a picture with HEAD before fetching it.
export function HEAD(): Response {
  return new Response(null, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': CACHE } });
}
