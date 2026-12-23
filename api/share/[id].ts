// /r/:id (rewritten here by vercel.json): a tiny HTML page whose meta tags
// make Farcaster and X show the result card. People are redirected to the
// game; crawlers only read the tags. Unknown ids get a generic card so a
// shared link never breaks.
import { MINIAPP_ORIGIN, displayName, fetchShareRow, formatOren, guestOutcomeFromRequest, shareIdFromRequest } from '../_lib/shareResult';
import { parseGuestPathId } from '../_lib/guestCard';
import { parsePaidPathId } from '../_lib/paidCard';

export const config = { runtime: 'edge' };

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: Request): Promise<Response> {
  // Links and pictures always point at www: X shows no picture for the
  // bare noxbingo.io address.
  const requestOrigin = new URL(req.url).origin;
  const origin = new URL(req.url).hostname === 'noxbingo.io' ? 'https://www.noxbingo.io' : requestOrigin;
  const guestOutcome = guestOutcomeFromRequest(req);
  // Paid links: <result id>, optionally followed by the player's card.
  const paid = guestOutcome
    ? null
    : parsePaidPathId(new URL(req.url).searchParams.get('id') || new URL(req.url).pathname.split('/').filter(Boolean).pop() || '');
  const id = paid?.id ?? shareIdFromRequest(req);
  const row = guestOutcome ? null : await fetchShareRow(id);

  let title = 'NoxBingo: Play Bingo, Win Crypto';
  let description = 'A real-money Solana bingo game. Pay with SOL or OREN, win OREN.';
  if (row) {
    const name = displayName(row) ?? 'A player';
    title = row.outcome === 'win'
      ? `${name} just won ${formatOren(row.amount_oren)} OREN on NoxBingo`
      : `${name} lost ${formatOren(row.amount_oren)} OREN on NoxBingo`;
    description = row.outcome === 'win'
      ? 'Think you can beat that? Play NoxBingo.'
      : 'Your turn to try. Play NoxBingo.';
  }

  if (guestOutcome) {
    title = guestOutcome === 'win'
      ? 'A player just won a free game of NoxBingo'
      : 'A player just played a free game of NoxBingo';
    description = guestOutcome === 'win'
      ? 'Think you can beat that? Play NoxBingo free.'
      : 'Your turn to try. Play NoxBingo free.';
  }

  // Guest links carry the player's card (?c=&m=), which the image draws.
  const guestId = guestOutcome ? `guest-${guestOutcome}` : null;
  const guestQuery = (() => {
    const from = new URL(req.url).searchParams;
    const keep = new URLSearchParams();
    for (const key of ['c', 'm']) {
      const value = from.get(key);
      if (value) keep.set(key, value);
    }
    const q = keep.toString();
    return q ? '?' + q : '';
  })();
  // Newer guest links carry the card in the path instead (no query string).
  const guestPath = guestOutcome
    ? parseGuestPathId(new URL(req.url).searchParams.get('id') || new URL(req.url).pathname.split('/').filter(Boolean).pop() || '')
    : null;
  // Guest pictures are drawn by /api/gi or /api/guest-image (fast enough for X).
  const imagePath = guestPath
    ? `/api/gi/${guestPath.base}.png`
    : guestOutcome
    ? `/api/guest-image?o=${guestOutcome}${guestQuery ? '&' + guestQuery.slice(1) : ''}`
    : row ? `/api/pc/${paid?.base ?? row.id}.png` : '/api/og/generic';
  const imageUrl = origin + imagePath;
  // Plain .png paths (no query string), like the guest pictures, for X.
  const xImageUrl = guestPath
    ? `${origin}/api/gi/${guestPath.base}-x.png`
    : row
    ? `${origin}/api/pc/${paid?.base ?? row.id}-x.png`
    : imageUrl + (imageUrl.includes('?') ? '&' : '?') + 'format=x';
  const pageUrl = guestPath
    ? `${origin}/r/${guestPath.base}`
    : guestId ? `${origin}/r/${guestId}${guestQuery}` : row ? `${origin}/r/${paid?.base ?? row.id}` : origin + '/';

  const embed = (actionType: 'launch_miniapp' | 'launch_frame') => JSON.stringify({
    version: '1',
    imageUrl,
    button: {
      title: '🎱 Play NoxBingo',
      action: {
        type: actionType,
        name: 'NoxBingo',
        url: MINIAPP_ORIGIN + '/miniapp',
        splashImageUrl: MINIAPP_ORIGIN + '/splash.png',
        splashBackgroundColor: '#0B0B45',
      },
    },
  });

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="NoxBingo" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${esc(imageUrl)}" />
<meta property="og:url" content="${esc(pageUrl)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${esc(xImageUrl)}" />
<meta name="fc:miniapp" content="${esc(embed('launch_miniapp'))}" />
<meta name="fc:frame" content="${esc(embed('launch_frame'))}" />
<style>html,body{margin:0;background:#0B0B45;color:#fff;font-family:system-ui,sans-serif}main{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:16px;text-align:center}a{color:#00E5FF}</style>
</head>
<body>
<main>
<p>${esc(title)}</p>
<a href="/">Play NoxBingo</a>
</main>
<script>location.replace('/');</script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400',
    },
  });
}
