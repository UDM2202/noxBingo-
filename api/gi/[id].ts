// /api/gi/guest-<win|loss>-<numbers>-<mask>[-x].png: the guest share
// picture, with the card in the path so the link has no query string
// (like the paid /api/og/:id pictures X shows). "-x" gives the 1200x630
// size X uses. Same drawing as /api/guest-image.
import type { ReactElement } from 'react';
import { ImageResponse } from '@vercel/og';
import { guestCardFromRequest, parseGuestPathId } from '../_lib/guestCard.js';
import { guestImage } from '../_lib/paidCard.js';
import { guestFonts } from '../_lib/guestFonts.js';

const CACHE = 'public, immutable, no-transform, max-age=86400';

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const id = parseGuestPathId(url.searchParams.get('id') || url.pathname.split('/').filter(Boolean).pop() || '');
  const compact = id?.compact ?? false;
  return new ImageResponse(guestImage(id?.outcome ?? 'loss', guestCardFromRequest(req), compact) as ReactElement, {
    width: 1200,
    height: compact ? 630 : 800,
    fonts: guestFonts(),
    headers: { 'Cache-Control': CACHE },
  });
}

// Link-preview crawlers may check a picture with HEAD before fetching it.
export function HEAD(): Response {
  return new Response(null, { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': CACHE } });
}
