import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useAuth } from '../hooks/useAuth';
import { useWalletProof, walletProofErrorText } from '../hooks/useWalletProof';
import { supabase } from '../lib/supabase';
import {
  loadGuestPrize, saveGuestPrize, clearGuestPrize, formatTimeLeft,
  getGuestPrizeStatus, getClaimChallenge, claimGuestPrize, claimErrorText,
  GuestPrizeError, type GuestPrizeStatus,
} from '../lib/guestPrize';

// Codes after which this prize can never be claimed from this device.
const FINAL_ERRORS = new Set(['not_found', 'expired', 'already_claimed', 'account_already_claimed']);

const box: React.CSSProperties = {
  padding: '20px', borderRadius: '12px', background: 'rgba(255,215,0,0.06)',
  border: '1px solid rgba(255,215,0,0.3)', marginBottom: '20px',
};
const primaryBtn: React.CSSProperties = {
  width: '100%', padding: '14px', fontSize: '15px', fontWeight: 700, letterSpacing: '0.05em',
  textTransform: 'uppercase', background: '#FFD700', border: 'none', borderRadius: '10px',
  color: '#0B0B45', cursor: 'pointer',
};
const secondaryBtn: React.CSSProperties = {
  width: '100%', padding: '14px', fontSize: '14px', fontWeight: 600, background: '#1A1A5E',
  border: '1px solid rgba(0,229,255,0.5)', borderRadius: '10px', color: '#00E5FF', cursor: 'pointer',
};

function ClaimPrize() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { publicKey } = useWallet();
  const { signChallenge } = useWalletProof();

  // The token comes from this device's storage, or from a ?token= link.
  const [fromLink] = useState(() => searchParams.get('token'));
  const [token] = useState(() => fromLink || loadGuestPrize()?.claimToken || null);
  const [status, setStatus] = useState<GuestPrizeStatus | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [paidTx, setPaidTx] = useState<string | null>(null);

  useEffect(() => {
    const t = token;
    if (!t) return;
    getGuestPrizeStatus(t)
      .then(s => {
        setStatus(s);
        if (fromLink && s.status === 'pending') saveGuestPrize({ claimToken: t, amountOren: s.amountOren, expiresAt: s.expiresAt });
        if (s.status !== 'pending') clearGuestPrize();
      })
      .catch(err => {
        const code = err instanceof GuestPrizeError ? err.code : 'server_error';
        if (FINAL_ERRORS.has(code)) clearGuestPrize();
        setLoadError(claimErrorText(code));
      });
  }, [token, fromLink]);

  async function handleClaim() {
    if (!token || !publicKey) return;
    setClaiming(true);
    setClaimError(null);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new GuestPrizeError('unauthorized');
      const { message } = await getClaimChallenge(token, accessToken);
      let proof;
      try {
        proof = await signChallenge(message);
      } catch (err) {
        setClaimError(walletProofErrorText(err, 'Tap "Claim prize" to try again.'));
        return;
      }
      const result = await claimGuestPrize(token, accessToken, proof.address, proof.signature);
      clearGuestPrize();
      setPaidTx(result.txSignature);
    } catch (err) {
      const code = err instanceof GuestPrizeError ? err.code : 'server_error';
      // A failed payout is recorded on the server for an admin to resend,
      // so this device has nothing left to do with the token either.
      if (FINAL_ERRORS.has(code) || code === 'payout_failed') clearGuestPrize();
      setClaimError(claimErrorText(code));
    } finally {
      setClaiming(false);
    }
  }

  const amount = status ? status.amountOren.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '';

  let body: React.ReactNode;
  if (paidTx) {
    body = (
      <div style={{ ...box, background: 'rgba(0,255,136,0.06)', borderColor: 'rgba(0,255,136,0.35)' }}>
        <p style={{ color: '#00FF88', fontWeight: 700, fontSize: '18px', marginBottom: '8px' }}>🪙 {amount} OREN sent to your wallet!</p>
        <a href={'https://explorer.solana.com/tx/' + paidTx} target="_blank" rel="noopener noreferrer"
          style={{ color: '#00E5FF', fontSize: '13px', textDecoration: 'underline' }}>View transaction</a>
      </div>
    );
  } else if (!token || loadError) {
    body = (
      <p style={{ color: '#FF6464', fontSize: '14px', marginBottom: '20px' }}>
        {loadError ?? 'No prize is waiting on this device. Prizes are saved in the browser you won them in.'}
      </p>
    );
  } else if (!status || authLoading) {
    body = <p style={{ color: '#8B8BD4', fontSize: '14px', marginBottom: '20px' }}>Loading your prize…</p>;
  } else if (status.status !== 'pending') {
    body = <p style={{ color: '#FF6464', fontSize: '14px', marginBottom: '20px' }}>{claimErrorText(status.status === 'expired' ? 'expired' : 'already_claimed')}</p>;
  } else {
    body = (
      <>
        <div style={box}>
          <p style={{ color: '#FFD700', fontWeight: 700, fontSize: '22px', marginBottom: '6px' }}>{amount} OREN</p>
          <p style={{ color: '#8B8BD4', fontSize: '13px' }}>Held for you for {formatTimeLeft(status.expiresAt)} more.</p>
        </div>

        <ol style={{ textAlign: 'left', color: '#8B8BD4', fontSize: '14px', paddingLeft: '20px', marginBottom: '20px', lineHeight: 1.8 }}>
          <li style={{ color: user ? '#00FF88' : '#fff' }}>{user ? '✓ Signed in' : 'Create an account or sign in'}</li>
          <li style={{ color: publicKey ? '#00FF88' : user ? '#fff' : undefined }}>{publicKey ? '✓ Wallet connected' : 'Connect a Solana wallet'}</li>
          <li style={{ color: user && publicKey ? '#fff' : undefined }}>Sign a message to prove the wallet is yours</li>
        </ol>

        {!user ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <button style={primaryBtn} onClick={() => navigate('/auth?mode=signup&next=/claim')}>Create account</button>
            <button style={secondaryBtn} onClick={() => navigate('/auth?next=/claim')}>I already have an account</button>
          </div>
        ) : !publicKey ? (
          <div style={{ display: 'flex', justifyContent: 'center' }}><WalletMultiButton /></div>
        ) : (
          <motion.button style={{ ...primaryBtn, opacity: claiming ? 0.6 : 1 }} disabled={claiming} onClick={handleClaim}
            whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}>
            {claiming ? 'Claiming…' : 'Claim prize'}
          </motion.button>
        )}
        {claimError && <p style={{ color: '#FF6464', fontSize: '13px', marginTop: '14px' }}>{claimError}</p>}
      </>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ maxWidth: '380px', width: '100%', textAlign: 'center' }}>
        <h2 style={{ fontSize: '28px', fontWeight: 700, color: '#FFD700', marginBottom: '24px', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          Claim your prize
        </h2>
        {body}
        <p style={{ marginTop: '12px' }}>
          <a href="/" style={{ color: '#5C5C9E', fontSize: '12px', textDecoration: 'none' }}>Back to lobby</a>
        </p>
      </motion.div>
    </div>
  );
}

export default ClaimPrize;
