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

const LINKS = {
  phantom: () => `https://phantom.app/ul/browse/${encodeURIComponent(here())}?ref=${encodeURIComponent(origin())}`,
  trust: () => `https://link.trustwallet.com/open_url?coin_id=501&url=${encodeURIComponent(here())}`,
  coinbase: () => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(here())}`,
}

type AdapterClass = typeof PhantomWalletAdapter | typeof TrustWalletAdapter | typeof CoinbaseWalletAdapter

function withAppLink<T extends AdapterClass>(Base: T, link: () => string): T {
  return class extends Base {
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
