import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/usePageMeta';

// The $Oren white paper (version 1.1). Keep this in step with the
// Word document it comes from: any change to the paper goes in both.

const SOLSCAN = 'https://solscan.io';

const text = { color: '#8B8BD4', fontSize: '14px', lineHeight: 1.7, margin: '0 0 12px' } as const;
const strong = { color: '#B8B8E8', fontWeight: 600 } as const;
const link = { color: '#00E5FF', textDecoration: 'none', wordBreak: 'break-all' } as const;

function H2({ children }: { children: ReactNode }) {
  return (
    <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#00E5FF', letterSpacing: '0.05em', margin: '36px 0 14px' }}>
      {children}
    </h2>
  );
}

function H3({ children }: { children: ReactNode }) {
  return <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#FFFFFF', margin: '22px 0 10px' }}>{children}</h3>;
}

function P({ children }: { children: ReactNode }) {
  return <p style={text}>{children}</p>;
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul style={{ ...text, paddingLeft: '20px' }}>
      {items.map((item, i) => (
        <li key={i} style={{ marginBottom: '8px' }}>{item}</li>
      ))}
    </ul>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <span style={strong}>{children}</span>;
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" style={link}>
      {children}
    </a>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const cell = { padding: '8px 10px', borderBottom: '1px solid rgba(255,255,255,0.06)', textAlign: 'left', verticalAlign: 'top' } as const;
  return (
    <div style={{ overflowX: 'auto', margin: '0 0 16px' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', color: '#8B8BD4' }}>
        <thead>
          <tr>
            {head.map(h => (
              <th key={h} style={{ ...cell, color: '#B8B8E8', fontWeight: 600 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((c, j) => (
                <td key={j} style={cell}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Whitepaper() {
  usePageMeta(
    'White Paper: $Oren Token — NoxBingo',
    'The $Oren white paper: token supply and distribution, ticket pricing, where entry fees go, the burn programme, fairness and risks for Nox Bingo on Solana.',
    '/whitepaper'
  );

  return (
    <div style={{ minHeight: '100vh', padding: '40px 20px', maxWidth: '760px', margin: '0 auto' }}>
      <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#FFD700', textAlign: 'center', letterSpacing: '0.05em', margin: '0 0 8px' }}>
        White Paper: $Oren Token
      </h1>
      <p style={{ ...text, textAlign: 'center', color: '#B8B8E8' }}>
        The Utility Token of the Silcor Ecosystem &amp; The Genesis Forge (TGF) Network
      </p>
      <div style={{ display: 'flex', justifyContent: 'center', gap: '20px', marginBottom: '28px' }}>
        <Link to="/" style={{ color: '#5C5C9E', fontSize: '13px', textDecoration: 'none' }}>Back to Lobby</Link>
        <Link to="/about" style={{ color: '#5C5C9E', fontSize: '13px', textDecoration: 'none' }}>About</Link>
      </div>

      <List
        items={[
          <><Label>Document version:</Label> 1.1 (pending legal review)</>,
          <><Label>Date:</Label> 6 December 2026</>,
          <><Label>Ecosystem:</Label> Silcor / The Genesis Forge (TGF)</>,
          <><Label>Token ticker:</Label> $Oren</>,
          <><Label>Network:</Label> Solana (SPL token)</>,
          <>
            <Label>Token contract address:</Label>{' '}
            <A href={`${SOLSCAN}/token/6EqY4SZKesXPzVJD3BhdFszYqnossy6t1gU43GSBqkQs`}>6EqY4SZKesXPzVJD3BhdFszYqnossy6t1gU43GSBqkQs</A>
          </>,
        ]}
      />

      <H2>Executive Summary</H2>
      <P>
        $Oren is the utility token of the Silcor ecosystem, built on the Solana blockchain. It launches with Nox Bingo,
        the first game from Nox Games, and is intended to extend across The Genesis Forge (TGF) products over time.
      </P>
      <P>
        A total of 2.6 billion $Oren were minted at creation, and no more can be created: mint and freeze authorities are
        permanently revoked. Supply can only fall, through a burn on every ticket bought with $Oren and a planned
        buyback-and-burn programme, down to a floor of 1.8 billion tokens. Half of the supply was placed in the public
        liquidity pool at launch and half is held in an Ecosystem Treasury, 850 million of which is held in a two-signer
        vault under a published 3-year commitment not to move it.
      </P>
      <P>Nothing in this paper is a promise of price, return or demand. See Section 8.</P>

      <H2>1. Token Specifications</H2>
      <Table
        head={['Item', 'Detail']}
        rows={[
          ['Name / Ticker', 'Oren / $Oren'],
          ['Network', 'Solana (SPL standard)'],
          ['Decimals', '8'],
          ['Total supply', '2,600,000,000 minted at creation (no more can be created)'],
          ['Mint authority', 'Revoked (set to none)'],
          ['Freeze authority', 'Revoked (set to none)'],
          ['Liquidity venue', 'Raydium'],
          ['Trading pair', '$Oren / SOL (Raydium WSOL-$Oren pool)'],
          ['LP tokens', '100% burned'],
          ['Launch reference price', '£0.01 per $Oren (a reference point only, not a peg or guarantee)'],
          ['Audit status', 'Not audited'],
        ]}
      />

      <H2>2. Supply &amp; Distribution</H2>
      <P>Total supply is divided into two equal allocations:</P>
      <List
        items={[
          <><Label>50% (1,300,000,000 $Oren): Public Liquidity Pool.</Label> For open-market trading and public availability. This is the only allocation from which burns are drawn.</>,
          <><Label>50% (1,300,000,000 $Oren): Ecosystem Treasury.</Label> Never burned. Used as a strategic reserve, for liquidity injections only if needed to support orderly trading for ecosystem utility, and for development, grants and future incentives.</>,
        ]}
      />
      <H3>Treasury structure</H3>
      <List
        items={[
          <>
            <Label>Locked Reserve:</Label> 850,000,000 $Oren (32.7% of total supply). Held in a dedicated Squads vault
            (address: <A href={`${SOLSCAN}/account/JCdHQvoVC569KyfEo5PrsrfbnoA5gqw29F84VaavM2Cp`}>JCdHQvoVC569KyfEo5PrsrfbnoA5gqw29F84VaavM2Cp</A>)
            with 2 members and an approval threshold of 2, so every transfer needs both members to approve. The founder
            commits not to propose or approve any transfer of the Locked Reserve before 6 December 2029. This is a
            commitment by the founder; it is not currently enforced by an on-chain time lock. The vault’s settings are
            published.
          </>,
          <><Label>Operating Treasury:</Label> 450,000,000 $Oren (17.3% of total supply). For liquidity injections, development, grants and incentives.</>,
        ]}
      />
      <H3>Operating Treasury controls</H3>
      <List
        items={[
          'Controlled by the founder through a 2-of-2 multisignature wallet. The second signer is an independent party. The Treasury is founder-controlled, and this paper does not claim otherwise.',
          'Every transfer is subject to a 72-hour timelock.',
          'Any release into circulation is announced at least 7 days in advance with the amount and purpose.',
          'Releases above 13,000,000 $Oren in a quarter require 14 days’ public notice instead of 7.',
          'Treasury and vault addresses are published and balances reported quarterly.',
          'Succession: In the event of the founder’s death, the second signer will be provided with the access information needed to continue managing the Treasury. Until then, the Operating Treasury remains under the founder’s control.',
        ]}
      />
      <P><Label>Disclosure:</Label> Treasury releases increase circulating supply and can offset the effect of burns.</P>

      <H2>3. Utility &amp; Pricing</H2>
      <H3>3.1 Pricing</H3>
      <List
        items={[
          <><Label>Ticket price:</Label> Nox Bingo tickets are priced in GBP: £3.50 for 1 card, £9 for 3 cards and £13 for 5 cards.</>,
          <><Label>Payment in $Oren:</Label> The amount is the GBP price divided by a $Oren/GBP rate set by the Operator in the game’s settings. Each game room keeps the rate in force when it was created. The player sees the exact amount before confirming. Pricing from a time-weighted average market price (TWAP) is planned but not yet live.</>,
          <><Label>Payment in SOL:</Label> Tickets can also be bought with SOL. The SOL amount is the GBP price converted to US dollars at a GBP/USD rate set by the Operator, then to SOL at the live SOL/USD price from Coinbase (or Kraken, then CoinGecko, if a source is unavailable). The player sees the amount before confirming, and the payment is checked against the price quoted to them when they paid.</>,
          <><Label>Price failure:</Label> If no live SOL price can be obtained from any source, SOL purchases are paused until it can. $Oren purchases use the Operator-set rate above, so a price-feed failure does not affect them.</>,
          <><Label>Prizes:</Label> All prizes are currently paid in $Oren, whichever currency the entry was paid in (see Section 4.1). Players can then sell their prize for the currency they prefer.</>,
        ]}
      />
      <H3>3.2 Current Utility</H3>
      <List
        items={[
          <><Label>Nox Bingo:</Label> $Oren is used to buy tickets (tickets can also be bought with SOL). Winnings are paid in $Oren, which players can keep, use, or sell on the open market for the currency they prefer.</>,
          <><Label>In-game sinks:</Label> $Oren is also used for item crafting, upgrades, badge creation and equipment repairs in Nox Games titles, creating repeat usage. These are planned features, not yet live.</>,
        ]}
      />
      <H3>3.3 Planned Utility</H3>
      <P>
        Further uses across TGF (publishing, community initiatives) are planned but not yet live. They are described in
        Section 7 as roadmap items, and $Oren’s usefulness there depends on their delivery.
      </P>

      <H2>4. Supply Reduction &amp; Two-Phase Model</H2>
      <H3>4.1 Where Entry Fees Go</H3>
      <P>
        Prizes are paid from the Nox Bingo prize treasury, which receives players’ entries. The prize treasury holds both
        $Oren and SOL, depending on how entries were paid, and pays all prizes in $Oren:
      </P>
      <List
        items={[
          <><Label>Solo:</Label> the player plays alone against the house. A win pays the $Oren value of the bundle price times the bundle multiplier (15× for 1 card, 6× for 3 cards, 3.5× for 5 cards), rounded down to two decimal places. The $Oren value uses the room’s $Oren/GBP rate, for entries paid in SOL too.</>,
          <><Label>Multiplayer:</Label> rooms hold up to 10 players. The pot is what the prize treasury received for the players’ entries: 80% of each $Oren entry (after the burn) and all of each SOL entry, valued in $Oren. The first player to complete a line wins 85% of the pot, and Nox Bingo keeps 15%. If two or more players complete a line on the same ball, the prize is split equally between them. If no one wins within 25 balls, the game ends without a winner, entries are not refunded, and they stay in the prize treasury.</>,
          <><Label>Burn:</Label> 20% of every $Oren entry is sent to the burn wallet in the same transaction as the payment, and the prize treasury receives the other 80%. Entries paid in SOL are not currently burned. Prizes are never reduced by the burn.</>,
          <><Label>Payouts:</Label> prizes are sent automatically from the prize treasury to the winner’s wallet, which must be the wallet that paid the entry. Each payout’s transaction link can be checked on Solscan.</>,
          <><Label>Free games:</Label> players who are not signed in can play free 1-card practice games. Free games end after 22 balls instead of 25, so the chance of winning is lower than in a paid 1-card game (about 2.4% against 4.4%). When guest prizes are switched on, a winning guest can claim the 1-card solo prize by creating an account and verifying a wallet within 48 hours; unclaimed prizes stay in the prize treasury. Guest prizes are limited to 500 $Oren a day in total, and free games to 20 an hour per connection.</>,
          <><Label>Operating revenue:</Label> what Nox Bingo keeps (the 15% multiplayer share, the house margin on solo play, and entries from games with no winner) stays in the prize treasury.</>,
          <>
            <Label>Prize treasury:</Label> wallet{' '}
            <A href={`${SOLSCAN}/account/Gahk26BjGG5BQR8AbRVwb3CSTh5rJquyZxN4cHR44sVz`}>Gahk26BjGG5BQR8AbRVwb3CSTh5rJquyZxN4cHR44sVz</A>.
            It receives 80% of each $Oren entry and all of each SOL entry, pays every prize, and is topped up from the
            Operating Treasury when needed, counted against the quarterly release notice rules in Section 2.
          </>,
          <><Label>Planned, not yet live:</Label> splitting every entry, in either currency, into 81.25% prize pool, 3.75% burn and 15% operating revenue; paying prizes in the currency of the entry; burning a share of SOL entries; and a minimum solvency reserve. This section will be updated when they go live.</>,
        ]}
      />

      <H3>4.2 Phase 1: Supply Reduction (Current)</H3>
      <P>Phase 1 reduces total supply from 2,600,000,000 to a floor of 1,800,000,000 $Oren (800,000,000 burned):</P>
      <P>
        <Label>1. Transaction burn.</Label> 20% of every ticket payment made in $Oren is sent directly to a dedicated burn
        wallet, in the same transaction as the payment:{' '}
        <A href={`${SOLSCAN}/account/FTNs3SYMQcriSvQh7xRyd2yoj4d4bhdrpsVMmREVYkQd`}>FTNs3SYMQcriSvQh7xRyd2yoj4d4bhdrpsVMmREVYkQd</A>
      </P>
      <P>
        Each month, by the 7th day, the full $Oren balance received in the previous month is burned using the token burn
        instruction. Each burn’s transaction link is published at @TheGenesisForge on X. Until burned, the tokens are held
        by the Operator in that wallet and are not counted as removed from supply.
      </P>
      <P>
        <Label>2. Revenue buyback-and-burn (planned, not yet live).</Label> Each quarter, 5% of gross Nox Games ticket
        revenue received in non-$Oren currency is used to buy $Oren on the open market in scheduled tranches, with a
        slippage cap, and the tokens are burned immediately. The percentage may be changed with 30 days’ notice.
      </P>
      <P><Label>Source of burns:</Label> All burns come from the public circulating supply. The Treasury is excluded.</P>
      <P>
        <Label>Verification:</Label> Every burn is on-chain. Transaction hashes and cumulative burned supply are published at
        The Genesis Forge media account and updated upon execution.
      </P>
      <P>
        Illustrative timeline (800M to burn; every ticket paid in $Oren, with 20% of each £3.50 ticket burned, or 70 $Oren):
      </P>
      <Table
        head={['Tickets / month', 'Transaction burn']}
        rows={[
          ['100,000', '~9.5 years'],
          ['500,000', '~23 months'],
          ['1,000,000', '~11 months'],
        ]}
      />
      <P>
        These are arithmetic illustrations, not forecasts. They assume 350 $Oren per £3.50 ticket (the £0.01 reference
        price), every ticket paid in $Oren and an unchanged token price. Tickets paid in SOL are not currently burned, so a
        mix that includes SOL takes longer; the planned buyback would shorten it. If the price rises, each ticket burns
        fewer tokens.
      </P>
      <P>
        <Label>Important:</Label> Burning reduces total supply. It does not guarantee any effect on price. Player sales of
        winnings may offset buying activity.
      </P>

      <H3>4.3 Phase 2: Supply Floor</H3>
      <List
        items={[
          <><Label>Trigger:</Label> Automatically when total supply reaches 1,800,000,000 $Oren.</>,
          <><Label>Burns stop.</Label> The transaction burn and any buyback programme end and are not resumed.</>,
          <><Label>20% allocation:</Label> The use of the 20% share of $Oren ticket payments that was burned will be decided and announced before Phase 2 begins. No staking rewards or other returns are promised.</>,
          'No new tokens can be created, since mint authority is revoked.',
        ]}
      />
      <Table
        head={['Metric', 'Phase 1', 'Phase 2']}
        rows={[
          ['Total supply', '2.6B to 1.8B', '1.8B (floor)'],
          ['Minting', 'None', 'None'],
          ['Treasury', '1.3B, unburned', '1.3B, unburned'],
          ['Maximum tradable supply at floor', 'n/a', '~950M (500M public + 450M operating treasury, if released)'],
          ['Burn / buyback', 'Active', 'Ended'],
        ]}
      />

      <H2>5. Ecosystem Interoperability (Planned)</H2>
      <P>
        The intention is for $Oren to connect future Silcor and TGF products, such as converting or using assets earned in
        one title in another. These are plans, not delivered features.
      </P>

      <H2>6. Roadmap</H2>
      <Table
        head={['Horizon', 'Focus', 'Detail']}
        rows={[
          ['1', 'Nox Bingo launch', '2.6B minted at creation, mint revoked, Raydium liquidity, ticket bundles priced in GBP and paid in $Oren or SOL'],
          ['2', 'Supply reduction & expansion', 'Transaction burn active and buyback planned; additional games and publishing tools as resources allow'],
          ['3', 'Supply floor', 'Burns end at 1.8B; Phase 2 allocation begins; further TGF integration. Roadmap items may change.'],
        ]}
      />

      <H2>7. The Genesis Forge (TGF)</H2>
      <H3>7.1 About TGF</H3>
      <P>
        The Genesis Forge (TGF) is a digital publishing and Web3 ecosystem that blends real-world and digital experiences
        through storytelling, gaming and community activity. Planned and current areas:
      </P>
      <List
        items={[
          <><Label>TGF Games / Nox Games:</Label> Nox Bingo is live. Further interactive titles are planned.</>,
          <><Label>The Obsidian Archive (WIP):</Label> A blockchain vault for archiving and discovering short stories and lore building.</>,
          <><Label>The Genesis Forge Publishing (planned):</Label> Digital books, magazines, comics, webtoons with interactive author income streams, narrative based NFTs.</>,
          <><Label>Community &amp; IRL initiatives (planned):</Label> Community spaces, reforestation and community restoration projects.</>,
        ]}
      />
      <H3>7.2 Role of $Oren</H3>
      <P>
        $Oren currently has one live use: Nox Bingo. The intention is for $Oren to be required across TGF products as they
        launch. Each product will state when and how $Oren is used.
      </P>
      <H3>7.3 Initial Liquidity &amp; Security</H3>
      <List
        items={[
          'Initial liquidity was established on Raydium. Pool size at launch: 1.3B.',
          <>
            100% of the LP tokens were burned using the token burn instruction on 10 October 2026 (
            <A href={`${SOLSCAN}/tx/5rkoZKjquPNffrXngQKy9gJ2fm8cA7vpz24v7gJ8ahoCU8DfTo55BqVfu9WUVssecm1y8UqTDhDGZw4FFJnf8Aub`}>transaction</A>
            ), so pool liquidity cannot be withdrawn.
          </>,
          <>
            Supply: 2.6B $Oren were minted at creation. No more can be created, and supply can only fall through burns.
            Freeze authority was revoked at token creation on 26 April 2026 (
            <A href={`${SOLSCAN}/tx/3LMm5Ms7bwuPsYbEA2JQF8ZUJFTpjJBwcqne5EhLaHrFU9ZHbQEYjhqenAHfRSwLqRjoZLacykQ3mpVL1eSzTTDo`}>transaction</A>
            ) and mint authority was revoked on 6 December 2026 (
            <A href={`${SOLSCAN}/tx/2j5zeCVXKykoFrL9sCpvvWThzz3HRNkwYjWyw4EPjpQUtxMoMwNWEA4mZe5tkHvUjJXToz48iwLibAXoXnxdrAvu`}>transaction</A>
            ).
          </>,
          'These measures do not remove other risks, including treasury releases and market risk (Section 8).',
        ]}
      />
      <H3>7.4 Market Liquidity</H3>
      <P>
        Deeper liquidity reduces slippage for players buying tickets and selling winnings, and matters more as supply falls
        toward the floor. The project may add liquidity from the Operating Treasury or partners. Any treasury contribution
        follows the release rules in Section 2.
      </P>
      <H3>7.5 Partnership Enquiries</H3>
      <P>
        Partners interested in liquidity, TGF media, gaming or reforestation initiatives can contact us on social media via
        DM on X at @TheGenesisForge, where you will be advised and directed accordingly. No partnership is a guarantee of
        price or stability.
      </P>

      <H2>8. Legal Framework, Disclosures &amp; Risk Factors</H2>
      <H3>8.1 About the Issuer</H3>
      <P>$Oren is issued and supported by The Genesis Forge (“the Operator”), currently run by a single founder. Registry pending.</P>
      <H3>8.2 Nature of $Oren</H3>
      <P>
        $Oren is designed as a utility token for accessing products and services within the Silcor and TGF ecosystems,
        starting with Nox Bingo.
      </P>
      <List
        items={[
          'Holding $Oren gives no shareholding, equity, voting, governance or ownership rights in the Operator or any affiliate.',
          '$Oren is not offered as an investment. No profit, price increase or return is promised or implied.',
          'The Operator does not control the market price of $Oren, which is set by trading on decentralised exchanges and may fall to zero.',
        ]}
      />
      <H3>8.3 Supply Reduction and Price</H3>
      <P>
        Burns and buybacks reduce total supply. They are not promises about price, liquidity or demand, and may be changed or
        ended as described in Section 4. Treasury releases can increase circulating supply.
      </P>
      <H3>8.4 Nox Bingo: Gambling Compliance</H3>
      <List
        items={[
          <><Label>Licensing:</Label> Process pending for relevant licences.</>,
          <><Label>Eligibility:</Label> Players must be 18 or over and in a permitted jurisdiction.</>,
          <>
            <Label>Fairness:</Label> Nox Bingo’s server makes fresh cards every game and draws balls with cryptographically
            secure random number generation; the first full row or column within 25 balls wins. Every payment and payout can
            be checked on Solscan, but the draw itself is run by the server and cannot yet be independently verified. Over
            the long run, solo games return about 67% (1 card), 76% (3 cards) and 70% (5 cards) of stakes.
            <br />
            In multiplayer, the winner receives 85% of the pot, but many games end without a winner, so the overall return
            depends on how many cards are in play and how entries were paid: with every entry paid in SOL, about 7% with 2
            cards, 30% with 10, 49% with 20 and 74% with 50 (the most a 10-player room can hold). Entries paid in $Oren
            return 20% less, because that share is burned.
          </>,
          <>
            <Label>Responsible play:</Label> Capital is at risk. By entering a paid game you acknowledge the chances of gain
            and loss. Free guest games let people try the game with no money at risk; they use one card and end after 22
            balls, so the chance of winning is lower than in a paid 1-card game. No limit on paid games is set, as games are designed to be low-stake,
            fun and quick gaming sessions, as a means to experience the Nox ecosystem. Do not chase losses; have fun, and if
            it is no longer fun, stop. Play for fun, only with money you can afford to lose, 18+ only, and winnings in $Oren
            can change in value.
          </>,
          <><Label>Know the signs:</Label> it may be a problem if you play for longer or spend more than you planned, chase losses, borrow to play, hide your play from others, or feel anxious or irritable when you stop.</>,
          <>
            <Label>Free, confidential help:</Label> National Gambling Helpline (GamCare), 0808 8020 133, open 24 hours,{' '}
            <A href="https://www.gamcare.org.uk">www.gamcare.org.uk</A>. BeGambleAware:{' '}
            <A href="https://www.begambleaware.org">www.begambleaware.org</A>. If you are in distress, Samaritans: 116 123.
          </>,
        ]}
      />
      <H3>8.5 Risk Factors</H3>
      <List
        items={[
          <><Label>Price volatility:</Label> $Oren may lose most or all of its value.</>,
          <><Label>Thin liquidity:</Label> Large trades can move the price sharply, and this risk grows as supply is reduced.</>,
          <><Label>Sell pressure:</Label> Players may sell winnings, offsetting buying activity.</>,
          <><Label>Founder and key-person risk:</Label> The project and the Operating Treasury are controlled by one person. Loss of keys, incapacity or departure could disrupt operations. In the event of the founder’s death, the second signer will be provided with the access information needed to continue managing the Treasury.</>,
          'Treasury releases may increase circulating supply.',
          <><Label>Technology risk:</Label> Dependence on Solana, Raydium, price feeds, wallets, smart contracts and the Operator’s game server, any of which may fail or be exploited.</>,
          <><Label>Operator-set rates:</Label> until market pricing goes live, ticket prices in $Oren and the GBP/USD rate are set by the Operator, not by the market. If they differ from market prices, tickets and prizes may be worth more or less than their GBP price.</>,
          <><Label>Game server:</Label> draws, wins and payouts are run by the Operator’s server, which holds the prize treasury’s key. A fault or compromise of that server could affect games and the prize treasury.</>,
          <><Label>Regulatory risk:</Label> Laws on crypto-assets, gambling and financial promotion may change and may restrict or end the project in some places.</>,
          <><Label>Forward-looking statements:</Label> Roadmap items are plans, not commitments.</>,
        ]}
      />
      <H3>8.6 Taxes</H3>
      <P>Holders and players are solely responsible for any taxes arising from acquiring, holding, trading, winning or using $Oren.</P>
      <H3>8.7 No Advice</H3>
      <P>Nothing in this paper is financial, legal, tax or investment advice.</P>
      <H3>8.8 Use of this Document</H3>
      <P>
        This white paper is for information only and is not a contract. Participation in any Silcor or Genesis Forge
        platform, including Nox Bingo, requires accepting the platform’s Terms of Service and eligibility checks at account
        creation. Holding or trading $Oren does not by itself constitute acceptance of any terms.
      </P>
      <P>
        Version 1.1, 6 December 2026. Unaudited. Not reviewed or verified by any regulator. This document is intended to
        provide true insight and information about The Genesis Forge (TGF) and our native token $Oren and our road map.
        Version 2.1 intends to update pending and future auditing and licensing requirements.
      </P>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '24px', marginTop: '40px' }}>
        <Link to="/" style={{ color: '#00E5FF', fontSize: '14px', textDecoration: 'none' }}>Play NoxBingo</Link>
        <Link to="/about" style={{ color: '#5C5C9E', fontSize: '14px', textDecoration: 'none' }}>About</Link>
      </div>
    </div>
  );
}

export default Whitepaper;
