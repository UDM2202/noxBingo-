import { useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { sdk } from '@farcaster/miniapp-sdk';
import { useAppEnv } from '../appEnv';
import { normaliseSignature, describeSignature, bytesToBase64, checkSignature, type CandidateKey } from '../utils/walletSignature';

export type WalletProof = {
  // The address that actually signed. Inside Farcaster this can differ from
  // the address the app connected to.
  address: string;
  // base64 of the 64-byte ed25519 signature, as the server expects.
  signature: string;
};

/** Thrown with a message that can be shown to the player as-is. */
export class WalletProofError extends Error {}

/**
 * Signs a one-time server challenge with the connected wallet, proving the
 * player controls it. Used for joining paid games and claiming guest prizes.
 */
export function useWalletProof() {
  const { publicKey, signMessage } = useWallet();
  const isFarcasterMiniApp = useAppEnv() === 'miniapp';

  const signChallenge = useCallback(async (challenge: string): Promise<WalletProof> => {
    if (!publicKey) throw new WalletProofError('Connect a wallet first.');
    if (!isFarcasterMiniApp && !signMessage) {
      throw new WalletProofError('This wallet cannot sign messages, so it cannot be verified. Try Phantom or Solflare.');
    }
    const message = new TextEncoder().encode(challenge);
    if (!isFarcasterMiniApp) {
      return { address: publicKey.toBase58(), signature: bytesToBase64(await signMessage!(message)) };
    }

    // Ask Farcaster directly and decode its signature ourselves. The
    // Farcaster wallet package assumes a base64 signature; when the real
    // format differs, the bytes come out wrong and the server rejects
    // every attempt.
    const provider = await sdk.wallet.getSolanaProvider();
    if (!provider) {
      throw new WalletProofError('Farcaster did not provide a Solana wallet, so this wallet cannot be verified.');
    }
    // Ask Farcaster which address it signs with right now. It can differ
    // from the address the app connected to (for example when the account
    // has both an embedded wallet and a linked wallet).
    let hostAddress: string | null = null;
    try {
      const res = await provider.request({ method: 'connect' });
      hostAddress = res?.publicKey ?? null;
    } catch (err) {
      console.warn('Farcaster connect lookup failed:', err);
    }

    const { signature } = await provider.signMessage(challenge);

    // Check the signature on the device against both addresses. If one
    // reading of it verifies against the exact challenge, send that.
    const keys: CandidateKey[] = [{ label: 'app', bytes: publicKey.toBytes() }];
    if (hostAddress && hostAddress !== publicKey.toBase58()) {
      try {
        keys.push({ label: 'farcaster', bytes: new PublicKey(hostAddress).toBytes() });
      } catch {
        console.warn('Farcaster returned an invalid address:', hostAddress);
      }
    }
    const check = await checkSignature(signature, challenge, keys);
    console.log('Farcaster signature check:', check.summary);

    const decoded = check.plainSignature ?? normaliseSignature(signature, message);
    if (!decoded) {
      console.error('Unreadable Farcaster signature:', describeSignature(signature));
      throw new WalletProofError('Farcaster returned a signature NoxBingo could not read. Please try again.');
    }
    // The signature proves ownership of whichever address signed it.
    const address = check.plainKeyLabel === 'farcaster' && hostAddress ? hostAddress : publicKey.toBase58();
    return { address, signature: bytesToBase64(decoded) };
  }, [publicKey, signMessage, isFarcasterMiniApp]);

  return { signChallenge };
}

/** A short, player-facing reason for a failed or cancelled signature. */
export function walletProofErrorText(err: unknown, retryHint: string): string {
  if (err instanceof WalletProofError) return err.message;
  const reason = (err instanceof Error ? err.message : String(err)).trim().slice(0, 160);
  return reason && !/reject|cancel|denied|declined/i.test(reason)
    ? `Wallet verification failed: ${reason}`
    : `Wallet verification was cancelled. ${retryHint}`;
}
