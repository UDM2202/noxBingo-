// /api/webhook: the webhookUrl in our Farcaster manifest. Farcaster clients
// POST signed events here when a player adds/removes NoxBingo or turns
// notifications on/off. The game server checks the signature and stores
// the token, so this only passes the request on unchanged.

export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const api = (process.env.API_URL || process.env.VITE_API_URL || '').replace(/\/$/, '');
  if (!api) return new Response(JSON.stringify({ error: 'API_URL is not set' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  const body = await req.text();
  if (body.length > 20_000) return new Response('Too large', { status: 413 });
  try {
    const res = await fetch(api + '/farcaster/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    return new Response(await res.text(), { status: res.status, headers: { 'Content-Type': 'application/json' } });
  } catch {
    // A 5xx makes Farcaster retry later.
    return new Response(JSON.stringify({ error: 'Game server unreachable' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
