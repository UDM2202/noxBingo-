import { useEffect, useState, type CSSProperties } from 'react'
import { sdk } from '@farcaster/miniapp-sdk'
import { loadReferralInfo, type ReferralInfo } from '../lib/referrals'
import { useAppEnv } from '../appEnv'

const INVITE_TEXT = 'Play NoxBingo with me and win OREN 🎱'

/**
 * The signed-in player's invite link and how close they are to the next
 * reward. NOX earned from invites is added to the balance when this loads
 * (onNoxAdded tells the lobby to show the new total).
 */
export default function InvitePanel({ onNoxAdded }: { onNoxAdded?: (amount: number) => void }) {
  const [info, setInfo] = useState<ReferralInfo | null>(null)
  const [copied, setCopied] = useState(false)
  const env = useAppEnv()
  // Phones get their own share menu too; on computers it often flashes
  // open and closes, so it's left out there.
  const canNativeShare =
    typeof navigator.share === 'function' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches

  useEffect(() => {
    let cancelled = false
    void loadReferralInfo().then(result => {
      if (cancelled || !result) return
      setInfo(result)
      if (result.noxCredit > 0) onNoxAdded?.(result.noxCredit)
    })
    return () => {
      cancelled = true
    }
    // Load once per visit to the lobby.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!info || !info.enabled) return null

  const max = Math.max(0, info.maxRewarded)
  const rewarded = Math.min(info.rewardsGranted, max)
  const rewardText = [
    info.rewardNox > 0 ? `${info.rewardNox.toLocaleString()} NOX` : null,
    info.rewardFreeGames > 0 ? `${info.rewardFreeGames} free game${info.rewardFreeGames === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(' + ')

  async function copyLink() {
    if (!info) return
    try {
      await navigator.clipboard.writeText(info.link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy your invite link:', info.link)
    }
  }

  function openExternal(url: string) {
    if (env === 'miniapp') void sdk.actions.openUrl(url)
    else window.open(url, '_blank', 'noopener,noreferrer')
  }

  function shareX() {
    if (!info) return
    openExternal(`https://x.com/intent/tweet?text=${encodeURIComponent(INVITE_TEXT)}&url=${encodeURIComponent(info.link)}`)
  }

  function shareWhatsApp() {
    if (!info) return
    openExternal(`https://wa.me/?text=${encodeURIComponent(`${INVITE_TEXT} ${info.link}`)}`)
  }

  function shareFarcaster() {
    if (!info) return
    if (env === 'miniapp') {
      sdk.actions.composeCast({ text: INVITE_TEXT, embeds: [info.link] }).catch(() => { /* closed */ })
      return
    }
    openExternal(`https://farcaster.xyz/~/compose?text=${encodeURIComponent(INVITE_TEXT)}&embeds[]=${encodeURIComponent(info.link)}`)
  }

  async function shareMore() {
    if (!info) return
    try {
      await navigator.share({ title: 'NoxBingo', text: INVITE_TEXT, url: info.link })
    } catch {
      /* closed the share menu */
    }
  }

  return (
    <div
      style={{
        marginTop: '20px',
        width: '100%',
        maxWidth: '360px',
        padding: '14px 16px',
        borderRadius: '12px',
        border: '1px solid rgba(255,215,0,0.3)',
        background: 'rgba(255,215,0,0.05)',
        textAlign: 'center',
      }}
    >
      <div style={{ color: '#FFD700', fontWeight: 700, fontSize: '14px', letterSpacing: '0.05em' }}>
        INVITE FRIENDS
      </div>
      <p style={{ color: '#B8B8E8', fontSize: '12px', margin: '6px 0 10px' }}>
        Get {rewardText} for each friend who signs up with your link and plays a paid game. Limited to your first {max} friends.
      </p>
      <div
        style={{
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#00E5FF',
          background: 'rgba(0,0,0,0.25)',
          borderRadius: '8px',
          padding: '8px',
          wordBreak: 'break-all',
          userSelect: 'all',
        }}
      >
        {info.link}
      </div>
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '10px' }}>
        <button onClick={copyLink} style={buttonStyle('#00E5FF')}>
          {copied ? 'Copied ✓' : 'Copy link'}
        </button>
        <button onClick={shareX} style={buttonStyle('#FFFFFF')}>
          X
        </button>
        <button onClick={shareWhatsApp} style={buttonStyle('#25D366')}>
          WhatsApp
        </button>
        <button onClick={shareFarcaster} style={buttonStyle('#C9B6F2')}>
          Farcaster
        </button>
        {canNativeShare && (
          <button onClick={shareMore} style={buttonStyle('#FFD700')}>
            More…
          </button>
        )}
      </div>
      <div style={{ marginTop: '12px' }}>
        <div style={{ height: '6px', borderRadius: '3px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
          <div style={{ width: `${max > 0 ? (rewarded / max) * 100 : 0}%`, height: '100%', background: '#FFD700' }} />
        </div>
        <p style={{ color: '#8B8BD4', fontSize: '11px', marginTop: '6px' }}>
          {rewarded}/{max} friends rewarded{rewarded >= max ? ' (offer used up)' : ''} · {info.invited} signed up · {info.qualified} played
          {info.freeGames > 0 && (
            <span style={{ color: '#FFD700' }}>
              {' · '}
              {info.freeGames} free game{info.freeGames === 1 ? '' : 's'} ready (Play Solo)
            </span>
          )}
        </p>
      </div>
    </div>
  )
}

function buttonStyle(color: string): CSSProperties {
  return {
    padding: '6px 16px',
    fontSize: '12px',
    fontWeight: 600,
    borderRadius: '8px',
    border: `1px solid ${color}66`,
    background: 'transparent',
    color,
    cursor: 'pointer',
  }
}
