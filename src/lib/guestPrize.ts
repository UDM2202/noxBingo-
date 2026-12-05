// A guest who wins a free game gets a real OREN prize, held by the server
// for a limited time. The claim token is the only proof the guest won, so
// it is kept in this browser until the prize is claimed or runs out. It
// must survive sign-up (and an email confirmation round trip), which is
// why it lives in localStorage rather than in page state.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const STORAGE_KEY = 'noxGuestPrize';

export type HeldGuestPrize = {
  claimToken: string;
  amountOren: number;
  expiresAt: string;
};

export function saveGuestPrize(prize: HeldGuestPrize): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prize));
  } catch {
    // Private mode or storage full: the claim link still works this session.
  }
}

export function loadGuestPrize(): HeldGuestPrize | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<HeldGuestPrize>;
    if (typeof p.claimToken !== 'string' || typeof p.expiresAt !== 'string') return null;
    if (new Date(p.expiresAt).getTime() <= Date.now()) {
      clearGuestPrize();
      return null;
    }
    return { claimToken: p.claimToken, amountOren: Number(p.amountOren) || 0, expiresAt: p.expiresAt };
  } catch {
    return null;
  }
}

export function clearGuestPrize(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
}

export function formatTimeLeft(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return 'expired';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return hours + 'h';
  return Math.max(1, Math.floor(ms / 60_000)) + 'm';
}

export type GuestPrizeStatus = {
  amountOren: number;
  expiresAt: string;
  status: 'pending' | 'claimed' | 'paid' | 'payout_failed' | 'expired';
};

export class GuestPrizeError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API_URL + '/guest-prize/' + path, init);
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new GuestPrizeError(body.error || 'server_error');
  return body as T;
}

export function getGuestPrizeStatus(token: string): Promise<GuestPrizeStatus> {
  return call(encodeURIComponent(token));
}

export function getClaimChallenge(token: string, accessToken: string): Promise<{ message: string }> {
  return call(encodeURIComponent(token) + '/challenge', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken },
  });
}

export function claimGuestPrize(
  token: string,
  accessToken: string,
  walletAddress: string,
  signature: string
): Promise<{ status: 'paid'; txSignature: string; amountOren: number }> {
  return call(encodeURIComponent(token) + '/claim', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress, signature }),
  });
}

export function claimErrorText(code: string): string {
  switch (code) {
    case 'not_found': return 'This prize could not be found.';
    case 'expired': return 'This prize has expired.';
    case 'already_claimed': return 'This prize has already been claimed.';
    case 'account_already_claimed': return 'Your account has already claimed a guest prize. It can only be claimed once per account.';
    case 'wallet_already_claimed': return 'This wallet has already claimed a guest prize. Try a different wallet.';
    case 'bad_signature': return 'Wallet signature could not be verified. Please try again.';
    case 'unauthorized': return 'Your sign-in has expired. Please sign in again.';
    case 'payout_failed': return 'The prize transfer failed. Support has been notified and can send it manually.';
    default: return 'Something went wrong. Please try again.';
  }
}
