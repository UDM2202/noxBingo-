// Invite links: https://www.noxbingo.io/?ref=CODE. The code is kept in this
// browser until the visitor signs in, then sent to the server once. Every
// few friends who sign up and play a paid game earn the inviter NOX points
// and free games (the numbers are set in the admin panel).
import { supabase } from './supabase';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const REF_KEY = 'noxReferralCode';
const BALANCE_KEY = 'noxbingo-balance';
const CODE_RE = /^[A-Za-z0-9]{6,16}$/;

export type ReferralInfo = {
  enabled: boolean;
  code: string;
  link: string;
  // Friends who earn the player a reward (the first N to play).
  maxRewarded: number;
  rewardNox: number;
  rewardFreeGames: number;
  invited: number;
  qualified: number;
  rewardsGranted: number;
  noxTotal: number;
  freeGames: number;
  noxCredit: number;
};

export function inviteLink(code: string): string {
  return 'https://www.noxbingo.io/?ref=' + encodeURIComponent(code);
}

/** Keeps a ?ref= code from the address bar until the visitor signs in. */
export function captureReferralCode(): void {
  try {
    const code = new URLSearchParams(window.location.search).get('ref');
    if (code && CODE_RE.test(code)) localStorage.setItem(REF_KEY, code.toUpperCase());
  } catch {
    /* private mode: the link just won't count */
  }
}

async function accessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** After sign-in: tells the server which invite this account came from (once). */
export async function claimStoredReferral(): Promise<void> {
  let code: string | null;
  try {
    code = localStorage.getItem(REF_KEY);
  } catch {
    return;
  }
  if (!code) return;
  const token = await accessToken();
  if (!token) return;
  try {
    const res = await fetch(API_URL + '/referrals/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ code }),
    });
    // Accepted or refused for good (own link, old account, bad code):
    // either way, don't send it again. Server errors are retried later.
    if (res.status < 500) localStorage.removeItem(REF_KEY);
  } catch {
    /* offline: try again next time */
  }
}

/** Adds NOX points to this browser's balance (where the game keeps them). */
export function addNox(amount: number): number {
  let balance = 1000;
  try {
    const saved = localStorage.getItem(BALANCE_KEY);
    if (saved) balance = parseInt(saved, 10) || 0;
    balance += amount;
    localStorage.setItem(BALANCE_KEY, String(balance));
  } catch {
    /* storage unavailable */
  }
  return balance;
}

/**
 * The signed-in player's invite link and progress. NOX earned since the
 * last check is added to the balance here (the server hands it over once).
 */
export async function loadReferralInfo(): Promise<ReferralInfo | null> {
  const token = await accessToken();
  if (!token) return null;
  try {
    const res = await fetch(API_URL + '/referrals/me', { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) return null;
    const body = (await res.json()) as Omit<ReferralInfo, 'link'>;
    if (body.noxCredit > 0) addNox(body.noxCredit);
    return { ...body, link: inviteLink(body.code) };
  } catch {
    return null;
  }
}
