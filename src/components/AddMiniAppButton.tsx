import { useEffect, useState } from 'react';
import { sdk } from '@farcaster/miniapp-sdk';
import { useAppEnv } from '../appEnv';

/**
 * Inside Farcaster only: asks the client to add NoxBingo to the player's
 * apps, which also offers to turn on notifications (new rooms, news).
 * Hidden once the app is added, and in a normal browser.
 */
function AddMiniAppButton() {
  const env = useAppEnv();
  const [state, setState] = useState<'hidden' | 'offer' | 'busy' | 'added'>('hidden');

  useEffect(() => {
    if (env !== 'miniapp') return;
    let cancelled = false;
    sdk.context
      .then(ctx => { if (!cancelled && ctx?.client && !ctx.client.added) setState('offer'); })
      .catch(() => { /* no context: don't offer */ });
    return () => { cancelled = true; };
  }, [env]);

  if (state === 'hidden') return null;
  if (state === 'added') {
    return <p style={{ fontSize: '12px', color: '#00FF88', margin: '8px 0 16px' }}>Added. You'll hear about new games.</p>;
  }

  const add = async () => {
    setState('busy');
    try {
      await sdk.actions.addMiniApp();
      setState('added');
    } catch {
      // Player said no, or the client refused: offer again later.
      setState('offer');
    }
  };

  return (
    <button
      onClick={add}
      disabled={state === 'busy'}
      style={{
        padding: '10px 20px',
        margin: '8px 0 16px',
        fontSize: '13px',
        fontWeight: 600,
        letterSpacing: '0.05em',
        textTransform: 'uppercase',
        background: 'rgba(0,229,255,0.1)',
        border: '1px solid rgba(0,229,255,0.5)',
        borderRadius: '10px',
        color: '#00E5FF',
        cursor: 'pointer',
        opacity: state === 'busy' ? 0.6 : 1,
      }}
    >
      Add NoxBingo · get game alerts
    </button>
  );
}

export default AddMiniAppButton;
