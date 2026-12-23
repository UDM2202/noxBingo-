// /api/guest-image?o=win|loss&c=...&m=...[&format=x]: the guest share
// picture (the player's bingo card). Runs as a standard Node function
// rather than an edge function: drawing the card needs more CPU than the
// edge allows, and X gives up on pictures that take too long.
import type { ReactElement } from 'react';
import { ImageResponse } from '@vercel/og';
import { guestCardFromRequest } from './_lib/guestCard.js';
import { guestImage } from './_lib/paidCard.js';
import { guestFonts } from './_lib/guestFonts.js';

export async function GET(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const compact = params.get('format') === 'x';
  const outcome = params.get('o') === 'win' ? 'win' : 'loss';
  return new ImageResponse(guestImage(outcome, guestCardFromRequest(req), compact) as ReactElement, {
    width: 1200,
    height: compact ? 630 : 800,
    fonts: guestFonts(),
    headers: { 'Cache-Control': 'public, immutable, no-transform, max-age=86400' },
  });
}

// Link-preview crawlers may check a picture with HEAD before fetching it;
// answer like the GET would, without drawing it.
export function HEAD(): Response {
  return new Response(null, {
    status: 200,
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, immutable, no-transform, max-age=86400' },
  });
}
