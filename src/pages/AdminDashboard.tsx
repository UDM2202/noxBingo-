import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001'

interface CardBundle {
  id: string
  cardCount: number
  priceGBP: number
  label: string
}

interface GameConfig {
  ballCap: number
  rakePercent: number
  bundles: CardBundle[]
  soloMultipliers: Record<string, number>
  noxBonusDisplay: number
  orenToGbpRate: number
  gbpToUsdtRate: number
  jackpotEnabled: boolean
  jackpotAmountOren: number
  jackpotOddsOneIn: number
  nigeriaPricingEnabled: boolean
  nigeriaDiscountPercent: number
  nigeriaVpnCheck: boolean
  nigeriaTimeZoneCheck: boolean
  referralEnabled: boolean
  freeMultiplayerEnabled?: boolean
  referralMaxRewarded: number
  referralRewardNox: number
  referralRewardFreeGames: number
}

interface Stats {
  totalUsers: number | null
  activeRooms: number
  activePlayers: number
  // Finished games from the server's game log (null until the
  // game_log migration is applied in Supabase).
  games?: {
    all: GameCounts
    last24h: GameCounts
    // Missing until the 7-day SQL update is run in Supabase.
    last7d?: GameCounts
  } | null
}

interface GameCounts {
  free: number
  solo: number
  multiplayer: number
  guestPlays: number
  signedInPlays: number
}

function getToken(): string | null {
  return sessionStorage.getItem('noxbingo-admin-token')
}

async function adminFetch(path: string, options: RequestInit = {}) {
  const token = getToken()
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
  })
  if (res.status === 401) {
    sessionStorage.removeItem('noxbingo-admin-token')
    throw new Error('SESSION_EXPIRED')
  }
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

const sectionStyle: React.CSSProperties = {
  background: '#1A1A5E',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '14px',
  padding: '20px 24px',
  marginBottom: '20px',
}
const labelStyle: React.CSSProperties = {
  fontSize: '11px',
  color: '#8B8BD4',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  marginBottom: '6px',
  display: 'block',
}
const inputStyle: React.CSSProperties = {
  padding: '8px 12px',
  backgroundColor: '#0B0B45',
  border: '1px solid rgba(255,255,255,0.15)',
  borderRadius: '8px',
  color: '#fff',
  fontSize: '14px',
  outline: 'none',
  width: '100%',
  boxSizing: 'border-box',
}
const saveButtonStyle: React.CSSProperties = {
  padding: '8px 20px',
  fontSize: '13px',
  fontWeight: 600,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  backgroundColor: '#0B0B45',
  border: '1px solid rgba(0,229,255,0.5)',
  borderRadius: '8px',
  color: '#00E5FF',
  cursor: 'pointer',
}

function AdminDashboard() {
  const navigate = useNavigate()
  const [config, setConfig] = useState<GameConfig | null>(null)
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)

  const redirectToLogin = useCallback(() => navigate('/admin'), [navigate])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [configData, statsData] = await Promise.all([
        adminFetch('/admin/config'),
        adminFetch('/admin/stats'),
      ])
      setConfig(configData)
      setStats(statsData)
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_EXPIRED') {
        redirectToLogin()
        return
      }
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [redirectToLogin])

  useEffect(() => {
    if (!getToken()) {
      redirectToLogin()
      return
    }
    loadAll()
  }, [loadAll, redirectToLogin])

  async function saveConfig(partial: Partial<GameConfig>, successMessage: string) {
    setError(null)
    setSavedMessage(null)
    try {
      const updated = await adminFetch('/admin/config', {
        method: 'PUT',
        body: JSON.stringify(partial),
      })
      setConfig(updated)
      setSavedMessage(successMessage)
      setTimeout(() => setSavedMessage(null), 3000)
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_EXPIRED') {
        redirectToLogin()
        return
      }
      setError(err instanceof Error ? err.message : 'Save failed')
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('noxbingo-admin-token')
    navigate('/admin')
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8B8BD4' }}>
        Loading…
      </div>
    )
  }

  if (!config) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FF6464' }}>
        {error || 'Could not load config.'}
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', padding: '32px 20px', maxWidth: '720px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#FFD700' }}>NoxBingo Admin</h1>
        <button
          onClick={handleLogout}
          style={{ fontSize: '12px', color: '#FF6464', background: 'rgba(255,100,100,0.1)', border: '1px solid rgba(255,100,100,0.3)', borderRadius: '8px', padding: '6px 14px', cursor: 'pointer' }}
        >
          Sign Out
        </button>
      </div>

      {error && <p style={{ color: '#FF6464', fontSize: '13px', marginBottom: '16px' }}>{error}</p>}
      {savedMessage && <p style={{ color: '#00FF88', fontSize: '13px', marginBottom: '16px' }}>{savedMessage}</p>}

      {/* Live stats */}
      <div style={sectionStyle}>
        <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Live Stats
        </h2>
        <div style={{ display: 'flex', gap: '32px' }}>
          <div>
            <span style={labelStyle}>Total Users</span>
            <span style={{ fontSize: '24px', fontWeight: 700, color: '#fff' }}>{stats?.totalUsers ?? '—'}</span>
          </div>
          <div>
            <span style={labelStyle}>Active Rooms</span>
            <span style={{ fontSize: '24px', fontWeight: 700, color: '#fff' }}>{stats?.activeRooms ?? 0}</span>
          </div>
          <div>
            <span style={labelStyle}>Active Players</span>
            <span style={{ fontSize: '24px', fontWeight: 700, color: '#fff' }}>{stats?.activePlayers ?? 0}</span>
          </div>
        </div>
        <h3 style={{ fontSize: '12px', color: '#8B8BD4', margin: '20px 0 8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Games Played
        </h3>
        {stats?.games ? (
          <table style={{ fontSize: '13px', color: '#fff', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: '#8B8BD4', textAlign: 'left' }}>
                <th style={{ padding: '4px 16px 4px 0', fontWeight: 500 }}></th>
                <th style={{ padding: '4px 16px 4px 0', fontWeight: 500 }}>Last 24h</th>
                <th style={{ padding: '4px 16px 4px 0', fontWeight: 500 }}>Last 7 days</th>
                <th style={{ padding: '4px 16px 4px 0', fontWeight: 500 }}>All time</th>
              </tr>
            </thead>
            <tbody>
              {([
                ['Free (guest) games', 'free'],
                ['Paid solo games', 'solo'],
                ['Multiplayer games', 'multiplayer'],
                ['Plays by guests', 'guestPlays'],
                ['Plays by signed-in users', 'signedInPlays'],
              ] as const).map(([label, key]) => (
                <tr key={key}>
                  <td style={{ padding: '4px 16px 4px 0', color: '#B8B8E8' }}>{label}</td>
                  <td style={{ padding: '4px 16px 4px 0' }}>{stats.games!.last24h[key]}</td>
                  <td style={{ padding: '4px 16px 4px 0' }}>{stats.games!.last7d?.[key] ?? '—'}</td>
                  <td style={{ padding: '4px 16px 4px 0' }}>{stats.games!.all[key]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p style={{ fontSize: '12px', color: '#5C5C9E' }}>
            Not available yet: the game_log table needs to be created in Supabase.
          </p>
        )}
        <button onClick={loadAll} style={{ ...saveButtonStyle, marginTop: '16px' }}>
          Refresh
        </button>
      </div>

      {/* Ball cap + rake */}
      <BallCapAndRakeSection config={config} onSave={saveConfig} />

      {/* Bundles */}
      <BundlesSection config={config} onSave={saveConfig} />

      {/* OREN and SOL pricing rates */}
      <PricingRatesSection config={config} onSave={saveConfig} />

      {/* Nox bonus */}
      <NoxBonusSection config={config} onSave={saveConfig} />

      {/* Jackpot */}
      <JackpotSection config={config} onSave={saveConfig} />

      {/* Nigeria regional price */}
      <NigeriaPricingSection config={config} onSave={saveConfig} />

      {/* Invite rewards */}
      <FreeRoomsSection config={config} onSave={saveConfig} />
      <ReferralSection config={config} onSave={saveConfig} />

      {/* Farcaster notifications */}
      <NotificationsSection />

      <p style={{ fontSize: '11px', color: '#5C5C9E', textAlign: 'center', marginTop: '24px' }}>
        Changes only apply to games created after saving — rooms already in progress keep the settings they started with.
      </p>
    </div>
  )
}

function BallCapAndRakeSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [ballCap, setBallCap] = useState(config.ballCap)
  const [rakePercent, setRakePercent] = useState(config.rakePercent * 100)

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Ball Cap & House Rake
      </h2>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '140px' }}>
          <label style={labelStyle}>Ball Cap (5–75)</label>
          <input
            type="number"
            min={5}
            max={75}
            value={ballCap}
            onChange={(e) => setBallCap(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
        <div style={{ flex: 1, minWidth: '140px' }}>
          <label style={labelStyle}>House Rake (%)</label>
          <input
            type="number"
            min={0}
            max={90}
            step={0.5}
            value={rakePercent}
            onChange={(e) => setRakePercent(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
      </div>
      <button
        onClick={() => onSave({ ballCap, rakePercent: rakePercent / 100 }, 'Ball cap and rake saved.')}
        style={saveButtonStyle}
      >
        Save
      </button>
    </div>
  )
}

function BundlesSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [bundles, setBundles] = useState<CardBundle[]>(config.bundles)
  const [multipliers, setMultipliers] = useState<Record<string, number>>(config.soloMultipliers)

  function updateBundle(index: number, field: keyof CardBundle, value: string) {
    setBundles(prev =>
      prev.map((b, i) =>
        i === index
          ? { ...b, [field]: field === 'cardCount' || field === 'priceGBP' ? Number(value) : value }
          : b
      )
    )
  }

  function updateMultiplier(bundleId: string, value: string) {
    setMultipliers(prev => ({ ...prev, [bundleId]: Number(value) }))
  }

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Card Bundles & Solo Payout Multipliers
      </h2>
      {bundles.map((bundle, i) => (
        <div key={bundle.id} style={{ display: 'flex', gap: '12px', marginBottom: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '100px' }}>
            <label style={labelStyle}>Label</label>
            <input value={bundle.label} onChange={(e) => updateBundle(i, 'label', e.target.value)} style={inputStyle} />
          </div>
          <div style={{ width: '90px' }}>
            <label style={labelStyle}>Cards</label>
            <input
              type="number"
              min={1}
              value={bundle.cardCount}
              onChange={(e) => updateBundle(i, 'cardCount', e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={{ width: '110px' }}>
            <label style={labelStyle}>Price (£)</label>
            <input
              type="number"
              min={0}
              step={0.01}
              value={bundle.priceGBP}
              onChange={(e) => updateBundle(i, 'priceGBP', e.target.value)}
              style={inputStyle}
            />
          </div>
          <div style={{ width: '110px' }}>
            <label style={labelStyle}>Solo Multiplier</label>
            <input
              type="number"
              min={0.1}
              step={0.1}
              value={multipliers[bundle.id] ?? ''}
              onChange={(e) => updateMultiplier(bundle.id, e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>
      ))}
      <button
        onClick={() => onSave({ bundles, soloMultipliers: multipliers }, 'Bundles and multipliers saved.')}
        style={{ ...saveButtonStyle, marginTop: '8px' }}
      >
        Save
      </button>
    </div>
  )
}

function PricingRatesSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [orenToGbpRate, setOrenToGbpRate] = useState(config.orenToGbpRate)
  const [gbpToUsdtRate, setGbpToUsdtRate] = useState(config.gbpToUsdtRate)

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Pricing Rates
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '12px' }}>
        Bundle prices are set in £. These two rates convert that into what a player
        actually pays — OREN converts directly through the first rate; SOL converts
        through the second rate plus a live SOL/USD price fetched at payment time.
      </p>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <label style={labelStyle}>£ per 1 OREN</label>
          <input
            type="number"
            min={0}
            step={0.01}
            value={orenToGbpRate}
            onChange={(e) => setOrenToGbpRate(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <label style={labelStyle}>USDT per £1</label>
          <input
            type="number"
            min={0}
            step={0.01}
            value={gbpToUsdtRate}
            onChange={(e) => setGbpToUsdtRate(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
      </div>
      <button
        onClick={() => onSave({ orenToGbpRate, gbpToUsdtRate }, 'Pricing rates saved.')}
        style={saveButtonStyle}
      >
        Save
      </button>
    </div>
  )
}

function NoxBonusSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [noxBonusDisplay, setNoxBonusDisplay] = useState(config.noxBonusDisplay)

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Nox Bonus
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '12px' }}>
        This is a cosmetic, off-chain display bonus only — it does not currently pay real OREN.
      </p>
      <div style={{ maxWidth: '160px', marginBottom: '16px' }}>
        <label style={labelStyle}>Bonus Amount</label>
        <input
          type="number"
          min={0}
          value={noxBonusDisplay}
          onChange={(e) => setNoxBonusDisplay(Number(e.target.value))}
          style={inputStyle}
        />
      </div>
      <button onClick={() => onSave({ noxBonusDisplay }, 'Nox bonus amount saved.')} style={saveButtonStyle}>
        Save
      </button>
    </div>
  )
}

function JackpotSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [jackpotEnabled, setJackpotEnabled] = useState(config.jackpotEnabled)
  const [jackpotAmountOren, setJackpotAmountOren] = useState(config.jackpotAmountOren)
  const [jackpotOddsOneIn, setJackpotOddsOneIn] = useState(config.jackpotOddsOneIn)

  // Treasury impact if every single game happened to hit the jackpot
  // back to back — not a real forecast, just a sanity-check number so
  // whoever's editing this doesn't accidentally set an amount that
  // could bleed the treasury faster than they realize.
  const impliedAvgCostPerGame = jackpotEnabled ? jackpotAmountOren / Math.max(jackpotOddsOneIn, 1) : 0;

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Jackpot
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '16px' }}>
        A fixed OREN prize paid on top of a winner's normal payout, on a random
        chance rolled once for the winner of each game that has a winner. The amount
        and the odds are published to players in the white paper, so update the
        paper whenever you change them. The jackpot amount does NOT grow over time
        and does NOT reset after a win — top it back up here whenever you like.
      </p>
      <div style={{ marginBottom: '16px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={jackpotEnabled}
            onChange={(e) => setJackpotEnabled(e.target.checked)}
            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
          />
          <span style={{ fontSize: '14px', color: '#fff', fontWeight: 600 }}>Jackpot enabled</span>
        </label>
      </div>
      <div style={{ display: 'flex', gap: '16px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <label style={labelStyle}>Jackpot Amount (OREN)</label>
          <input
            type="number"
            min={0}
            step={1}
            value={jackpotAmountOren}
            onChange={(e) => setJackpotAmountOren(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <label style={labelStyle}>Odds — 1 in N games</label>
          <input
            type="number"
            min={2}
            step={1}
            value={jackpotOddsOneIn}
            onChange={(e) => setJackpotOddsOneIn(Number(e.target.value))}
            style={inputStyle}
          />
        </div>
      </div>
      <p style={{ fontSize: '11px', color: '#5C5C9E', marginBottom: '16px' }}>
        Implied average jackpot cost per game with a winner: ~{impliedAvgCostPerGame.toLocaleString(undefined, { maximumFractionDigits: 3 })} OREN
        (jackpot amount ÷ odds — a rough long-run average, not what any single game costs).
      </p>
      <button
        onClick={() =>
          onSave(
            { jackpotEnabled, jackpotAmountOren, jackpotOddsOneIn },
            'Jackpot settings saved.'
          )
        }
        style={saveButtonStyle}
      >
        Save
      </button>
    </div>
  )
}

function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '12px' }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: '18px', height: '18px', cursor: 'pointer' }}
      />
      <span style={{ fontSize: '14px', color: '#fff', fontWeight: 600 }}>{label}</span>
    </label>
  )
}

interface GeoCheck {
  ip: string
  country: string | null
  vpnOrProxy: boolean
  timeZone: string | null
  nigeriaPrice: boolean
}

function NigeriaPricingSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [enabled, setEnabled] = useState(config.nigeriaPricingEnabled ?? true)
  const [discount, setDiscount] = useState(config.nigeriaDiscountPercent ?? 36.67)
  const [vpnCheck, setVpnCheck] = useState(config.nigeriaVpnCheck ?? true)
  const [timeZoneCheck, setTimeZoneCheck] = useState(config.nigeriaTimeZoneCheck ?? true)
  const [check, setCheck] = useState<GeoCheck | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const multiplier = 1 - (Number(discount) || 0) / 100

  async function runCheck() {
    setCheckError(null)
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      setCheck(await adminFetch('/admin/geo-check?tz=' + encodeURIComponent(tz)))
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Check failed')
    }
  }

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Nigeria Price
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '16px' }}>
        Players confirmed to be in Nigeria get this discount on every bundle. Anyone the
        server can't confirm (VPN, proxy, data-centre connection, or a lookup that fails)
        pays the normal price. A solo win pays the usual multiple of what they paid.
      </p>
      <Checkbox checked={enabled} onChange={setEnabled} label="Nigeria price enabled" />
      <div style={{ maxWidth: '220px', marginBottom: '12px' }}>
        <label style={labelStyle}>Discount (%)</label>
        <input
          type="number"
          min={0}
          max={90}
          step={0.01}
          value={discount}
          onChange={(e) => setDiscount(Number(e.target.value))}
          style={inputStyle}
        />
      </div>
      <p style={{ fontSize: '11px', color: '#8B8BD4', marginBottom: '12px' }}>
        Nigeria prices:{' '}
        {config.bundles.map(b => `${b.label} £${(Math.round(b.priceGBP * multiplier * 100) / 100).toFixed(2)}`).join(' · ')}
      </p>
      <Checkbox checked={vpnCheck} onChange={setVpnCheck} label="No discount on VPN / proxy connections" />
      <Checkbox checked={timeZoneCheck} onChange={setTimeZoneCheck} label="Also require a Nigerian device time zone" />
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          onClick={() =>
            onSave(
              { nigeriaPricingEnabled: enabled, nigeriaDiscountPercent: discount, nigeriaVpnCheck: vpnCheck, nigeriaTimeZoneCheck: timeZoneCheck },
              'Nigeria price saved.'
            )
          }
          style={saveButtonStyle}
        >
          Save
        </button>
        <button onClick={runCheck} style={{ ...saveButtonStyle, borderColor: 'rgba(255,215,0,0.4)', color: '#FFD700' }}>
          Check my connection
        </button>
      </div>
      {checkError && <p style={{ color: '#FF6464', fontSize: '12px', marginTop: '10px' }}>{checkError}</p>}
      {check && (
        <p style={{ fontSize: '12px', color: '#B8B8E8', marginTop: '10px' }}>
          Country: {check.country ?? 'unknown'} · VPN/proxy: {check.vpnOrProxy ? 'yes' : 'no'} · Time zone: {check.timeZone || 'unknown'} ·{' '}
          <strong style={{ color: check.nigeriaPrice ? '#00FF88' : '#FFD700' }}>
            {check.nigeriaPrice ? 'would get the Nigeria price' : 'normal price'}
          </strong>
        </p>
      )}
    </div>
  )
}

interface ReferralStats {
  invited: number
  qualified: number
  rewards: number
  freeGamesUsed: number
}

function ReferralSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const [enabled, setEnabled] = useState(config.referralEnabled ?? true)
  const [maxRewarded, setMaxRewarded] = useState(config.referralMaxRewarded ?? 5)
  const [rewardNox, setRewardNox] = useState(config.referralRewardNox ?? 250)
  const [rewardFreeGames, setRewardFreeGames] = useState(config.referralRewardFreeGames ?? 1)
  const [stats, setStats] = useState<ReferralStats | null>(null)
  const [statsError, setStatsError] = useState<string | null>(null)

  useEffect(() => {
    adminFetch('/admin/referral-stats')
      .then(setStats)
      .catch(err => setStatsError(err instanceof Error ? err.message : 'Not available'))
  }, [])

  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Invite Rewards
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '16px' }}>
        Each signed-in player gets an invite link (shown in the lobby). Every friend who signs up
        through it and plays a paid game earns the player the reward below, for their first friends
        up to the limit. Free games are 1-card solo games with the normal paid odds and a real OREN
        prize. Keep the About page FAQ in step if you change these.
      </p>
      <Checkbox checked={enabled} onChange={setEnabled} label="Invite rewards enabled" />
      <div style={{ display: 'flex', gap: '16px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '150px' }}>
          <label style={labelStyle}>Max rewarded friends</label>
          <input type="number" min={0} step={1} value={maxRewarded} onChange={(e) => setMaxRewarded(Number(e.target.value))} style={inputStyle} />
        </div>
        <div style={{ flex: 1, minWidth: '150px' }}>
          <label style={labelStyle}>NOX per friend</label>
          <input type="number" min={0} step={1} value={rewardNox} onChange={(e) => setRewardNox(Number(e.target.value))} style={inputStyle} />
        </div>
        <div style={{ flex: 1, minWidth: '150px' }}>
          <label style={labelStyle}>Free games per friend</label>
          <input type="number" min={0} step={1} value={rewardFreeGames} onChange={(e) => setRewardFreeGames(Number(e.target.value))} style={inputStyle} />
        </div>
      </div>
      <button
        onClick={() =>
          onSave(
            { referralEnabled: enabled, referralMaxRewarded: maxRewarded, referralRewardNox: rewardNox, referralRewardFreeGames: rewardFreeGames },
            'Invite rewards saved.'
          )
        }
        style={saveButtonStyle}
      >
        Save
      </button>
      <p style={{ fontSize: '12px', color: '#B8B8E8', marginTop: '12px' }}>
        {stats
          ? `${stats.invited} signed up through invites · ${stats.qualified} played a paid game · ${stats.rewards} rewards given · ${stats.freeGamesUsed} free games used`
          : statsError
            ? `Stats not available yet (${statsError}). Run the referrals SQL in Supabase.`
            : 'Loading stats…'}
      </p>
    </div>
  )
}

// Free multiplayer rooms (guests and signed-in players, no prizes).
// One tap turns them on or off and saves straight away.
function FreeRoomsSection({
  config,
  onSave,
}: {
  config: GameConfig
  onSave: (partial: Partial<GameConfig>, msg: string) => void
}) {
  const on = config.freeMultiplayerEnabled ?? true
  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Guest Multiplayer (Free Rooms)
      </h2>
      <p style={{ fontSize: '12px', color: '#5C5C9E', marginBottom: '16px' }}>
        The "Free Room with Friends" button in the lobby. Guests and signed-in players can create or
        join free rooms with no payment and no prizes. Turning it off hides the button and stops new
        free rooms; games already running finish normally.
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button
          role="switch"
          aria-checked={on}
          onClick={() => onSave({ freeMultiplayerEnabled: !on }, on ? 'Free rooms turned off.' : 'Free rooms turned on.')}
          style={{
            position: 'relative',
            width: '52px',
            height: '28px',
            borderRadius: '14px',
            border: '1px solid ' + (on ? 'rgba(0,229,255,0.6)' : 'rgba(255,255,255,0.2)'),
            background: on ? 'rgba(0,229,255,0.25)' : 'rgba(255,255,255,0.06)',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <span
            style={{
              position: 'absolute',
              top: '3px',
              left: on ? '27px' : '3px',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: on ? '#00E5FF' : '#5C5C9E',
              transition: 'left 0.15s',
            }}
          />
        </button>
        <span style={{ fontSize: '13px', fontWeight: 600, color: on ? '#00E5FF' : '#8B8BD4' }}>
          {on ? 'ON — free rooms are open' : 'OFF — free rooms are closed'}
        </span>
      </div>
    </div>
  )
}

export default AdminDashboard
interface NotifyStatus {
  ready: boolean
  subscribers: number | null
  reason: string | null
}

interface NotifyResult {
  subscribers: number
  sent: number
  rateLimited: number
  invalidRemoved: number
  failedRequests: number
}

// Announcements to players who added NoxBingo in Farcaster and turned
// notifications on. Farcaster limits: title 32 characters, message 128,
// one notification per player every 30 seconds, 100 a day.
function NotificationsSection() {
  const [status, setStatus] = useState<NotifyStatus | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [path, setPath] = useState('/miniapp')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<NotifyResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    adminFetch('/admin/notifications')
      .then(setStatus)
      .catch((err) => setStatus({ ready: false, subscribers: null, reason: err instanceof Error ? err.message : 'Could not load' }))
  }
  useEffect(load, [])

  const send = async () => {
    if (!window.confirm(`Send "${title}" to ${status?.subscribers ?? 0} players?`)) return
    setSending(true)
    setError(null)
    setResult(null)
    try {
      setResult(await adminFetch('/admin/notifications/send', { method: 'POST', body: JSON.stringify({ title, body, path }) }))
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed')
    } finally {
      setSending(false)
    }
  }

  const tooLong = title.length > 32 || body.length > 128
  return (
    <div style={sectionStyle}>
      <h2 style={{ fontSize: '14px', color: '#00E5FF', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        Farcaster Notifications
      </h2>
      <p style={{ fontSize: '13px', color: '#B8B8E8', marginBottom: '12px' }}>
        Subscribers: <strong style={{ color: '#fff' }}>{status?.subscribers ?? '—'}</strong>
        {status && !status.ready && status.reason && <span style={{ color: '#FFB020', marginLeft: '8px' }}>{status.reason}</span>}
      </p>
      <label style={labelStyle}>Title ({title.length}/32)</label>
      <input style={inputStyle} value={title} maxLength={32} onChange={(e) => setTitle(e.target.value)} placeholder="New rooms are open" />
      <label style={{ ...labelStyle, marginTop: '12px' }}>Message ({body.length}/128)</label>
      <textarea style={{ ...inputStyle, minHeight: '64px', resize: 'vertical' }} value={body} maxLength={128} onChange={(e) => setBody(e.target.value)} placeholder="Jump in and seal the line." />
      <label style={{ ...labelStyle, marginTop: '12px' }}>Opens page</label>
      <input style={inputStyle} value={path} onChange={(e) => setPath(e.target.value)} placeholder="/miniapp" />
      <button
        onClick={send}
        disabled={sending || !title.trim() || !body.trim() || tooLong || !status?.subscribers}
        style={{ ...saveButtonStyle, marginTop: '16px', opacity: sending || !title.trim() || !body.trim() || !status?.subscribers ? 0.5 : 1 }}
      >
        {sending ? 'Sending…' : 'Send to all subscribers'}
      </button>
      {error && <p style={{ color: '#FF6464', fontSize: '13px', marginTop: '12px' }}>{error}</p>}
      {result && (
        <p style={{ color: '#00FF88', fontSize: '13px', marginTop: '12px' }}>
          Sent to {result.sent} of {result.subscribers}.
          {result.rateLimited > 0 && ` ${result.rateLimited} skipped (sent too recently).`}
          {result.invalidRemoved > 0 && ` ${result.invalidRemoved} expired subscriptions removed.`}
          {result.failedRequests > 0 && ` ${result.failedRequests} requests failed.`}
        </p>
      )}
    </div>
  )
}
