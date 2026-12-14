import { WalletReadyState } from '@solana/wallet-adapter-base'
import { PhantomWalletAdapter, TrustWalletAdapter, CoinbaseWalletAdapter } from '@solana/wallet-adapter-wallets'

/**
 * Phone browsers (Chrome, Brave, Safari) have no wallet extensions, so
 * Phantom, Trust and Coinbase show as "not detected" there and tapping
 * them only opened the wallet's website. These versions instead open
 * the current page inside that wallet app's own browser (its official
 * "browse" link), where the wallet is built in and connects normally.
 *
 * Inside a wallet's browser, or on desktop with the extension, the
 * wallet is detected and these behave exactly like the normal adapters.
 * Solflare and the Mobile Wallet Adapter already open their apps, so
 * they are left as they are.
 */

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  return /Android|iPhone|iPad|iPod/i.test(ua) || iPadOS
}

const here = () => window.location.href
const origin = () => window.location.origin

const isAndroid = () => /Android/i.test(navigator.userAgent)

const trustLink = () => {
  const universal = `https://link.trustwallet.com/open_url?coin_id=501&url=${encodeURIComponent(here())}`
  // On Android, open the installed app straight from its own link
  // scheme. If Trust isn't installed, the browser falls back to the
  // normal Trust link (which offers the download).
  if (isAndroid()) {
    return `intent://open_url?coin_id=501&url=${encodeURIComponent(here())}#Intent;scheme=trust;package=com.wallet.crypto.trustapp;S.browser_fallback_url=${encodeURIComponent(universal)};end`
  }
  return universal
}

const LINKS = {
  phantom: () => `https://phantom.app/ul/browse/${encodeURIComponent(here())}?ref=${encodeURIComponent(origin())}`,
  trust: trustLink,
  coinbase: () => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(here())}`,
}

// The app-link adapters that exist, by wallet name, so a tap in the
// wallet list can open the app straight away (see openWalletAppOnTap).
const appLinkAdapters = new Map<string, { opensApp(): boolean; openApp(): void }>()

type AdapterClass = typeof PhantomWalletAdapter | typeof TrustWalletAdapter | typeof CoinbaseWalletAdapter

function withAppLink<T extends AdapterClass>(Base: T, link: () => string): T {
  return class extends Base {
    // A mixin's constructor has to take any[] (TypeScript rule).
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...args: any[]) {
      super(...(args as [undefined]))
      appLinkAdapters.set((this as unknown as { name: string }).name, { opensApp: () => this.useAppLink, openApp: () => { window.location.href = link() } })
    }

    private get useAppLink(): boolean {
      const state = super.readyState
      return isMobileBrowser() && state !== WalletReadyState.Installed && state !== WalletReadyState.Unsupported
    }

    get readyState(): WalletReadyState {
      return this.useAppLink ? WalletReadyState.Loadable : super.readyState
    }

    async connect(): Promise<void> {
      if (this.useAppLink) {
        window.location.href = link()
        return
      }
      return super.connect()
    }

    // Never jump to the wallet app on page load, only when tapped.
    async autoConnect(): Promise<void> {
      if (this.useAppLink) return
      return super.autoConnect()
    }
  }
}

export const MobilePhantomWalletAdapter = withAppLink(PhantomWalletAdapter, LINKS.phantom)
export const MobileTrustWalletAdapter = withAppLink(TrustWalletAdapter, LINKS.trust)
export const MobileCoinbaseWalletAdapter = withAppLink(CoinbaseWalletAdapter, LINKS.coinbase)

/**
 * Phones only open a wallet app (instead of the wallet's website) when
 * the jump happens during the tap itself. The wallet list normally
 * connects a moment after the tap, which is too late, and tapping a
 * wallet that was already picked before did nothing at all. Call this
 * from the tap: it opens the app right away and returns true, or
 * returns false when the wallet should connect normally.
 */
export function openWalletAppOnTap(walletName: string): boolean {
  const adapter = appLinkAdapters.get(walletName)
  if (!adapter || !adapter.opensApp()) return false
  adapter.openApp()
  return true
}
