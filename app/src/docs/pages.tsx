import { A, C, Callout, Cards, Code, Figure, H2, H3, List, P, Shot, Table, type DocPage } from "./ui";

const Steps = ({ items }: { items: [string, string, string?][] }) => (
  <ol className="d-steps">
    {items.map(([t, d, tag]) => (
      <li key={t}>
        <b>{t}</b>
        <span>{d}</span>
        {tag && <><br /><small>{tag}</small></>}
      </li>
    ))}
  </ol>
);
import { ChuteDiagram, SystemDiagram, TouchDiagram } from "./diagrams";

const PROGRAM = "FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw";

export const PAGES: DocPage[] = [
  {
    href: "/docs",
    title: "Introduction",
    group: "Overview",
    lead: "Parachute is a crash market: YES pays $1 the second SOL, BTC or ETH touches a line. A SOL perp and bag cover are built on the same engine, so a long can carry its own parachute.",
    sections: [
      { id: "docs", title: "These docs" },
      { id: "problem", title: "The problem" },
      { id: "what", title: "What Parachute does" },
      { id: "three", title: "Three products, one engine" },
      { id: "why-magicblock", title: "Why a rollup" },
      { id: "next", title: "Where to go next" },
    ],
    body: () => (
      <>
        <Shot src="/docs/markets.jpg" caption="The Markets page: live crash lines on SOL, BTC and ETH, the odds chart, the latest trades and the Buy YES ticket." />
        <H2 id="docs">These docs</H2>
        <Table
          head={["Page", "Read it to…"]}
          rows={[
            [<A to="/docs/how-it-works">How it works</A>, "see the whole system on one diagram"],
            [<A to="/docs/crash">A crash, step by step</A>, "follow one market from opening to payout and receipt"],
            [<A to="/docs/markets">Crash markets</A>, "learn the lines, the assets, the quotes and the history stat"],
            [<A to="/docs/perps">SOL-PERP</A>, "trade with leverage and pack a parachute above your liquidation"],
            [<A to="/docs/cover">Bag cover</A>, "size YES to a memecoin bag by beta"],
            [<A to="/docs/watcher">The watcher</A>, "see how a touch is detected and why two feeds must agree"],
            [<A to="/docs/safety">What keeps the money safe</A>, "check every guard between your USDC and a bad payout"],
            [<A to="/docs/pricing">Pricing</A>, "see where the odds come from"],
            [<A to="/docs/pool">Liquidity pool</A>, "provide the other side and earn premiums, fees and funding"],
            [<A to="/docs/architecture">Architecture</A>, "understand accounts, the rollup and Magic Actions"],
            [<A to="/docs/addresses">Addresses</A>, "look up every devnet account"],
          ]}
        />
        <H2 id="problem">The problem</H2>
        <P>
          Memecoins don't crash on their own. They crash <strong>with SOL, only harder</strong>. Over the last year a 10% SOL drop meant roughly a 12% drop in a typical memecoin bag. FARTCOIN fell 1.41× as hard as SOL, WIF 1.12×, BONK 1.08×.
        </P>
        <P>
          You can't insure a memecoin directly. Most have no oracle, their prices are thin, and one whale can push them around. SOL is different: it's deep, liquid, and has a fast, honest price feed. It also explains about half of a memecoin's daily moves.
        </P>
        <H2 id="what">What Parachute does</H2>
        <List>
          <li>
            <strong>You pick a line:</strong> SOL −10%, −20% or −30%, BTC −10% or ETH −10%, within a week.
          </li>
          <li>
            <strong>You pay a premium up front.</strong> It's the most you can ever lose: no liquidation, no funding, no margin calls.
          </li>
          <li>
            <strong>If the price touches the line, every YES pays $1.</strong> The touch is checked every 100&nbsp;ms inside a MagicBlock rollup, two Pyth feeds must agree, and the payout lands in your balance within seconds.
          </li>
          <li>
            <strong>Everything settles on Solana.</strong> Each market ends with a receipt: the low, the high, the touch time and a hash chain of every price it saw.
          </li>
        </List>
        <H2 id="three">Three products, one engine</H2>
        <Table
          head={["Product", "What it is", "Who it's for"]}
          rows={[
            [<strong>Crash markets</strong>, "YES / NO prediction markets: will SOL, BTC or ETH touch the line before expiry?", "Anyone with a view on a crash, buy and sell any time"],
            [<strong>Bag cover</strong>, "Crash-market YES sized to your memecoin bag by beta", "Memecoin holders who don't want to sell"],
            [<strong>SOL-PERP</strong>, "Long or short up to 20× against the pool, with TP / SL and one-click trading", "Traders, who can pack a parachute above their liquidation"],
          ]}
        />
        <P>
          Cover <em>is</em> a YES position on a crash market, bought at the right size. The perp and the markets share one pool, one oracle and one balance, so a long and its parachute open in a single rollup transaction.
        </P>
        <H2 id="why-magicblock">Why a rollup</H2>
        <P>
          A crash market has to know the moment SOL crosses the line, and it has to stop selling cover the instant it does. On Solana that means a keeper bot polling and racing every buyer. In a MagicBlock Ephemeral Rollup the market reads the oracle itself, on a crank, every 100&nbsp;ms, and every purchase goes through the same account the crank writes to. A sale can't land after the line is touched, because both happen in one place.
        </P>
        <Callout kind="ok" title="Live on devnet">
          Program <C>{PROGRAM}</C>. Get test USDC from the in-app faucet and try it at <A to="/app">/app</A>.
        </Callout>
        <H2 id="next">Where to go next</H2>
        <Cards
          items={[
            { to: "/docs/how-it-works", title: "How it works", text: "The life of a market, from opening to receipt." },
            { to: "/docs/cover", title: "Cover your bag", text: "Sizing by beta, and what you're actually buying." },
            { to: "/docs/perps", title: "SOL-PERP", text: "Leverage, funding, TP / SL on a MagicBlock crank." },
            { to: "/docs/architecture", title: "Architecture", text: "Accounts, the rollup, and Magic Actions." },
          ]}
        />
      </>
    ),
  },
  {
    href: "/docs/how-it-works",
    title: "How it works",
    group: "Overview",
    lead: "A market opens on Solana, lives in the rollup while it's watched, and comes back to Solana with a receipt.",
    sections: [
      { id: "picture", title: "The whole picture" },
      { id: "life", title: "Life of a market" },
      { id: "touch", title: "What counts as a touch" },
      { id: "money", title: "Where the money goes" },
    ],
    body: () => (
      <>
        <H2 id="picture">The whole picture</H2>
        <Figure caption="Trading happens in the rollup. Money and receipts live on Solana. Magic Actions carry results across when the rollup commits.">
          <SystemDiagram />
        </Figure>
        <H2 id="life">Life of a market</H2>
        <List ordered>
          <li>
            <strong>Open.</strong> The admin creates a <C>Series</C> on Solana: the line (for example SOL −10% from the current price), the expiry, the volatility used for pricing and the capacity. The capacity is reserved from the LP pool right away, so every dollar of YES the market can ever sell is already backed.
          </li>
          <li>
            <strong>Delegate.</strong> The market's <C>Watcher</C> account is delegated to the MagicBlock rollup, and a crank is scheduled that calls <C>tick</C> every 100&nbsp;ms.
          </li>
          <li>
            <strong>Trade.</strong> Buyers buy YES from the watcher at the on-chain quote. Holders can sell YES back at the live bid. Sales close 60 seconds before expiry, and freeze the moment any print reaches the line.
          </li>
          <li>
            <strong>Resolve.</strong> If SOL holds at or below the line for 2 seconds across 5+ distinct prints, the market resolves YES. Otherwise it resolves NO at expiry.
          </li>
          <li>
            <strong>Claim.</strong> YES holders call <C>claim</C> in the rollup and the payout is credited to their ledger immediately. The app does this for you.
          </li>
          <li>
            <strong>Settle.</strong> <C>settle</C> commits the watcher to Solana and schedules a Magic Action, <C>settle_series</C>, which pays winners from the pool and writes the receipt onto the series.
          </li>
        </List>
        <H2 id="touch">What counts as a touch</H2>
        <Figure caption="One bad print can't trigger, or steal, a payout. Sales freeze on the first print at the line, before the touch is confirmed.">
          <TouchDiagram />
        </Figure>
        <Table
          head={["Rule", "Value", "Why"]}
          rows={[
            ["Time at or below the line", "2 seconds of publish time", "A flash wick doesn't last 2 seconds"],
            ["Distinct prints at or below", "5 or more", "One bad print can't resolve a market"],
            ["Feed age", "ignored if older than 10 s", "A stalled oracle can't freeze or resolve anything"],
            ["Sales freeze", "on the first print at or below the line", "Nobody can buy cover after the fact"],
          ]}
        />
        <H2 id="money">Where the money goes</H2>
        <List>
          <li>
            <strong>Premiums</strong> go to the pool. If the market resolves NO, the pool keeps them and the reserved capacity is freed.
          </li>
          <li>
            <strong>Payouts</strong> come out of the capacity that was reserved when the market opened. The pool can never owe more than it set aside.
          </li>
          <li>
            <strong>Sell-backs</strong> are refunded only out of premiums that market took in, so the reserve stays whole.
          </li>
          <li>
            <strong>Your balance</strong> lives in a ledger in the rollup, backed by USDC in your bank account on Solana. Withdrawing commits the ledger and a Magic Action, <C>pay_out</C>, sends the USDC.
          </li>
        </List>
      </>
    ),
  },
  {
    href: "/docs/cover",
    title: "Cover your bag",
    group: "Products",
    lead: "Cover pays you if SOL touches the line, sized so the payout matches what your bag is expected to lose.",
    sections: [
      { id: "beta", title: "Sizing by beta" },
      { id: "example", title: "A worked example" },
      { id: "pick", title: "Picking a line" },
      { id: "covers", title: "What it doesn't cover" },
    ],
    body: () => (
      <>
        <Shot src="/docs/cover.jpg" caption="Bag cover: scan a wallet or try a sample bag, pick a floor, and buy YES sized to it." />
        <H2 id="beta">Sizing by beta</H2>
        <P>
          Beta is how far a coin moves when SOL moves 1%. We fit it on six months of daily closes and test it on the next six, so the numbers you see were checked on data the fit never saw.
        </P>
        <Code lang="formula">{`cover = bag value × β × drop

  bag value  what you hold, in USD
  β          the coin's measured beta to SOL
  drop       the line: 10%, 20% or 30%`}</Code>
        <Table
          head={["Token", "β to SOL", "Bag on SOL's 10 worst days", "After the SOL part is covered"]}
          rows={[
            ["FARTCOIN", "1.41", "−153%", "−8%"],
            ["WIF", "1.12", "−117%", "−2%"],
            ["BONK", "1.08", "−122%", "−11%"],
            ["MEW", "1.17", "−108%", "+13%"],
          ]}
        />
        <H2 id="example">A worked example</H2>
        <P>
          You hold $5,000 of WIF (β 1.12) and pick the −20% line. If SOL falls 20%, the bag is expected to lose $5,000 × 1.12 × 0.20 = <strong>$1,120</strong>. You buy $1,120 of YES on the −20% market. If SOL touches the line, you get $1,120.
        </P>
        <P>The premium is the market's YES price times the cover. At 6¢ that's about $67 for a week.</P>
        <Callout title="Connect a wallet and the app does this for you">
          The Cover page reads your mainnet holdings (or a pasted address), prices each token with live data, applies its beta and quotes all three lines. You can also add holdings by hand.
        </Callout>
        <H2 id="pick">Picking a line</H2>
        <List>
          <li>
            <strong>−10%</strong> pays often and costs the most. It's for when you think a dump is close.
          </li>
          <li>
            <strong>−20%</strong> is the middle: a real crash, a moderate price.
          </li>
          <li>
            <strong>−30%</strong> is cheap disaster cover for the week everything breaks.
          </li>
        </List>
        <H2 id="covers">What it doesn't cover</H2>
        <Callout kind="warn" title="Cover tracks SOL, not your coin">
          It pays on the SOL-driven part of a crash. A rug, a team dumping or a token-specific collapse is not covered. Beta is measured, not promised. If SOL never touches the line, the premium is gone, like any insurance you didn't need.
        </Callout>
      </>
    ),
  },
  {
    href: "/docs/crash",
    title: "A crash, step by step",
    group: "Overview",
    lead: "One market from opening to payout, with what runs where at each step. Market #16 on devnet went through every one of these.",
    sections: [
      { id: "steps", title: "The steps" },
      { id: "receipt", title: "The receipt" },
      { id: "missed", title: "If it never touches" },
    ],
    body: () => (
      <>
        <H2 id="steps">The steps</H2>
        <Steps
          items={[
            ["The keeper opens a market", "create_series reads the price from Pyth Core on Solana and sets the line, say SOL −10% for 7 days, with its capacity and pricing vol. The pool reserves the full payout for it.", "Solana · create_series"],
            ["The market moves into the rollup", "Its Watcher is delegated to MagicBlock's rollup and a crank is scheduled to call tick every 100 ms.", "Solana → rollup · delegate, start_watch"],
            ["You buy YES", "buy_cover reads the watcher's latest price, quotes the one-touch odds plus a margin and moves USDC from your Ledger. No popup with one-click trading.", "rollup · buy_cover · ~0.3 s"],
            ["The price reaches the line", "The first Pyth Lazer print at or below the line freezes sales on the same account, so no one can buy YES after the crash has started.", "rollup · tick"],
            ["Both feeds must agree", "The print only counts if Pyth Core's push feed is under 60 s old and also within 0.5% of the line. One bad feed can't pay out the pool.", "rollup · tick + cross-check"],
            ["The touch is confirmed", "Once the price has held at or below the line for 2 seconds across 5+ prices, the market resolves YES.", "rollup · tick"],
            ["You're paid", "claim credits $1 per YES to your Ledger in the rollup. You can withdraw it to your wallet on Solana any time.", "rollup · claim"],
            ["The receipt lands on Solana", "settle commits the watcher. A Magic Action runs settle_series on Solana, which moves the payouts from the pool and stores the low, the high, the touch time and the hash chain on the Series.", "rollup → Solana · settle_series"],
          ]}
        />
        <Shot src="/docs/receipt.jpg" caption="The receipt for market #16: SOL touched its line, the touch was confirmed in about 2 seconds and $100 of YES was paid." />
        <H2 id="receipt">The receipt</H2>
        <P>
          Every distinct price the watcher saw is folded into a sha256 chain. The head of that chain, the low, the high, the touch time and the number of prices are written to the market's <C>Series</C> account on Solana, so anyone can check the result without trusting the app.
        </P>
        <H2 id="missed">If it never touches</H2>
        <P>
          At expiry the market resolves NO. The pool keeps the premiums, the reserved payout is freed, and the keeper opens next week's market at the new price.
        </P>
      </>
    ),
  },
  {
    href: "/docs/markets",
    title: "Crash markets",
    group: "Products",
    lead: "Every line is a YES / NO market on SOL, BTC or ETH. YES pays $1 if the price touches the line before expiry. Buy it, sell it back, or just watch the odds.",
    sections: [
      { id: "shape", title: "Market shape" },
      { id: "assets", title: "SOL, BTC and ETH" },
      { id: "history", title: "How often it really happens" },
      { id: "quotes", title: "Buy and sell quotes" },
      { id: "feed", title: "Odds chart and trade feed" },
      { id: "liq", title: "Perp liquidations at each line" },
    ],
    body: () => (
      <>
        <Shot src="/docs/markets.jpg" caption="Markets: the list with an asset filter, the market detail with odds and history, Buy YES and market info." />
        <H2 id="shape">Market shape</H2>
        <Table
          head={["Field", "Weekly markets"]}
          rows={[
            ["Question", "Will SOL (or BTC, ETH) touch the line before expiry?"],
            ["Lines", "SOL −10%, −20%, −30%; BTC −10%; ETH −10%, from the price at open"],
            ["Expiry", "7 days; a new week opens when one ends"],
            ["Payout", "$1 per YES share, credited the moment the touch is confirmed"],
            ["Counterparty", "The LP pool holds NO, fully reserved"],
          ]}
        />
        <H2 id="assets">SOL, BTC and ETH</H2>
        <P>
          The asset lives in the top byte of each market's <C>vol_bps</C> (volatility never needs more than 24 bits), so markets opened before BTC and ETH existed still read as SOL with no account migration. Each asset has its own pair of feeds:
        </P>
        <Table
          head={["Asset", "In the rollup (Pyth Lazer)", "On Solana (Pyth Core push)"]}
          rows={[
            ["SOL", <C>ENYweb…S4jPu</C>, <C>7UVimf…pjLiE</C>],
            ["BTC", <C>71wtTR…5Z51sr</C>, <C>4cSM2e…VPSPo</C>],
            ["ETH", <C>5vaYr1…tqVWPvG</C>, <C>42amVS…YFX6XC</C>],
          ]}
        />
        <P>SOL-PERP and bag cover stay on SOL: the perp parachute only uses SOL lines.</P>
        <H2 id="history">How often it really happens</H2>
        <P>
          Each weekly market shows how often its asset actually fell that far: over every 7-day window in the last ~12 months of Coinbase daily candles, did the low reach the line? On Dec 8 2026 that was SOL −10%: 26% of weeks (market odds ~32%), SOL −20%: 7% (~7%), SOL −30%: 2% (~1%), BTC −10%: 12% (~11%). The model and the record agree closely.
        </P>
        <H2 id="quotes">Buy and sell quotes</H2>
        <P>Both sides are computed on chain, from the live rollup price, at the moment you trade:</P>
        <Code lang="quotes">{`fair  = P(SOL touches the line before expiry)
ask   = fair × (1 + margin)          you buy YES here
bid   = fair − fair × margin / 2     you sell YES here
margin = 20%`}</Code>
        <P>
          Your buy carries a <C>max_premium</C> and your sell a <C>min_refund</C>, so if the price moves between the quote and the trade, the trade fails instead of filling worse. See <A to="/docs/pricing">Pricing</A> for the formula.
        </P>
        <H2 id="feed">Odds chart and trade feed</H2>
        <P>
          Each market card shows its YES odds over the last ~90 minutes, recomputed from SOL's price history with the same formula the program uses, and the latest buys and sells read straight from the rollup. Each trade carries the market's account as a read-only marker, so <C>getSignaturesForAddress</C> on the rollup returns that market's trades and nothing else.
        </P>
        <H2 id="liq">Perp liquidations at each line</H2>
        <P>
          Every market card says how many SOL-PERP longs would liquidate before SOL reaches its line, and how much size that is. A crash market and a liquidation map are the same picture seen from two sides.
        </P>
      </>
    ),
  },
  {
    href: "/docs/perps",
    title: "SOL-PERP",
    group: "Products",
    lead: "Long or short SOL up to 20× against the pool, marked to the same oracle as the crash markets, with orders watched every 100 ms.",
    sections: [
      { id: "terms", title: "Terms" },
      { id: "funding", title: "Funding" },
      { id: "orders", title: "TP / SL on a MagicBlock crank" },
      { id: "manage", title: "Partial close and margin" },
      { id: "parachute", title: "Long + parachute" },
      { id: "settle", title: "How the pool settles" },
    ],
    body: () => (
      <>
        <Shot src="/docs/perps.jpg" caption="Perps: candles with crash lines and liquidation levels, the crash ladder, and the order ticket." />
        <H2 id="terms">Terms</H2>
        <Table
          head={["", ""]}
          rows={[
            ["Max leverage", "20×"],
            ["Fee", "0.08% of size, on open and close"],
            ["Liquidation", "equity (collateral + PnL − funding) at or below 1% of size"],
            ["Max profit per position", "5× collateral, reserved while it's open"],
            ["Counterparty", "the pool, at the oracle price; no order book, no slippage"],
            ["Capacity", "$100k of pool liquidity reserved for perps on devnet"],
          ]}
        />
        <H2 id="funding">Funding</H2>
        <P>
          Every position pays a small borrow rate of 0.1 bp an hour. The crowded side pays up to 1 bp an hour more, scaled by how lopsided open interest is. The pool carries the skew, so it receives that funding. Funding accrues continuously through an index: your position stores the index when it opens and pays the difference when it closes.
        </P>
        <Code lang="funding">{`rate(side) = 0.1 bp/h + 1 bp/h × skew   (skew only on the crowded side)
owed       = size × (index_now − index_at_open)`}</Code>
        <H2 id="orders">TP / SL on a MagicBlock crank</H2>
        <P>
          After your first trade the app <strong>arms</strong> your position: <C>arm_trader</C> schedules a crank inside the rollup that runs <C>check_orders</C> every 100&nbsp;ms for 7 days. Each run reads the oracle and:
        </P>
        <List>
          <li>closes the position at the oracle price if take-profit or stop-loss is hit,</li>
          <li>liquidates it if equity is at or below maintenance.</li>
        </List>
        <P>No keeper bot is involved. On devnet the crank closed a test position at its take-profit on its own. <C>liquidate</C> also stays open to anyone as a manual backstop.</P>
        <H2 id="manage">Partial close and margin</H2>
        <List>
          <li>
            <strong>Close any share</strong> of a position: 25%, 50% or all of it in the app. PnL, fee and funding are booked for that share and the rest keeps its entry price.
          </li>
          <li>
            <strong>Add margin</strong> to move your liquidation price away.
          </li>
          <li>
            <strong>Remove margin</strong> as long as leverage stays at or under 20× and equity stays above twice maintenance.
          </li>
        </List>
        <H2 id="parachute">Long + parachute</H2>
        <Figure caption="A 5× long with a parachute on the −10% market. If SOL crashes, the market pays before the perp liquidates.">
          <ChuteDiagram />
        </Figure>
        <P>
          On the Trade page, tick <strong>Pack a parachute</strong>. The app picks the crash market whose line sits above your liquidation price and buys enough YES to pay back your margin and fees if it's touched. The long and the YES go out in <strong>one rollup transaction</strong>: both fill or neither does.
        </P>
        <H2 id="settle">How the pool settles</H2>
        <P>
          The book lives in the rollup. Every minute, <C>sync_perps</C> commits it, and a Magic Action, <C>settle_perps</C>, books the change in traders' net PnL into the pool on Solana: gains come out of the reserve, losses and fees go to free liquidity. Only the change since the last sync applies, so a sync can run any number of times.
        </P>
      </>
    ),
  },
  {
    href: "/docs/one-click",
    title: "One-click trading",
    group: "Products",
    lead: "Sign once, then trade with no wallet popups. The key in your browser can trade but can never withdraw.",
    sections: [
      { id: "how", title: "How it works" },
      { id: "can", title: "What a session key can do" },
      { id: "safety", title: "Safety" },
    ],
    body: () => (
      <>
        <H2 id="how">How it works</H2>
        <List ordered>
          <li>The app makes a fresh keypair and keeps it in this browser.</li>
          <li>
            Your wallet signs one Solana transaction, <C>open_session</C>, which records that key and an expiry (24 hours in the app, up to 7 days) in a <C>Session</C> account for your wallet. The same transaction sends the key 0.003 SOL for crank fees.
          </li>
          <li>Rollup trades are then signed by the session key. The program checks the session account before every trade.</li>
        </List>
        <H2 id="can">What a session key can do</H2>
        <Table
          head={["Action", "Session key", "Wallet"]}
          rows={[
            ["Buy cover / YES, sell YES", "yes", "yes"],
            ["Open, close, partially close a perp", "yes", "yes"],
            ["Add / remove margin, set TP / SL", "yes", "yes"],
            ["Withdraw USDC", "no", "yes"],
            ["Revoke the session", "no", "yes"],
          ]}
        />
        <H2 id="safety">Safety</H2>
        <Callout kind="ok" title="Withdrawals always need your wallet">
          On devnet, a test session key tried to withdraw and the program rejected it. Turn the session off from the wallet menu at any time; <C>revoke_session</C> ends it on chain.
        </Callout>
        <P>Clearing site data removes the key from your browser. It also expires on its own.</P>
      </>
    ),
  },
  {
    href: "/docs/watcher",
    title: "The watcher",
    group: "Design",
    lead: "Each market's watcher reads two independent price feeds every 100 ms inside a MagicBlock rollup, and every sale goes through it.",
    sections: [
      { id: "one-account", title: "One account, two jobs" },
      { id: "tick", title: "What a tick does" },
      { id: "two-feeds", title: "Two feeds must agree" },
      { id: "receipt", title: "Receipts" },
      { id: "cranks", title: "Cranks" },
    ],
    body: () => (
      <>
        <Shot src="/docs/receipts.jpg" caption="Receipts: every market, how it resolved, the lowest price seen and how many prices were hashed." />
        <H2 id="one-account">One account, two jobs</H2>
        <P>
          The crank writes each new price into the <C>Watcher</C>, and <C>buy_cover</C> reads and writes the same account. The rollup runs them one after the other, so a purchase always sees the latest price. When a print reaches the line, sales stop on that same account, and no purchase can land after it.
        </P>
        <H2 id="tick">What a tick does</H2>
        <List>
          <li>Reads the SOL feed (Pyth Lazer, published by MagicBlock's pricing oracle inside the rollup) and ignores it if it's older than 10 seconds.</li>
          <li>Skips duplicate prints: only new (price, publish time) pairs count.</li>
          <li>Tracks the low, the high and the run of prints at or below the line.</li>
          <li>Freezes sales on the first print at or below the line.</li>
          <li>Counts a print toward the touch only if Pyth Core's push feed agrees (see below).</li>
          <li>Resolves YES once that run reaches 2 seconds and 5 prints, or NO at expiry.</li>
        </List>
        <H2 id="two-feeds">Two feeds must agree</H2>
        <P>
          The fast feed is Pyth Lazer, published inside the rollup by MagicBlock's pricing oracle. The second opinion is Pyth Core's push feed on Solana (Wormhole-verified, a separate delivery path), which the rollup clones read-only. A Lazer print at or below the line only counts if the push feed is under 60 seconds old and also at or within 0.5% of the line. If they disagree the count holds, nothing confirms, and trading stays frozen until it clears.
        </P>
        <Table
          head={["Case", "What happens"]}
          rows={[
            ["Lazer below the line, push feed agrees", "The print counts; 5 prints over 2 s resolve YES"],
            ["Lazer below the line, push feed far above", "Ignored: one bad feed can't pay out the pool"],
            ["Push feed stale (> 60 s)", "No touch can confirm until it's fresh again"],
          ]}
        />
        <H2 id="receipt">Receipts</H2>
        <P>
          Every distinct print is folded into a sha256 hash chain. When the market settles, the low, the high, the touch time, the print count and the head of the chain are written to the <C>Series</C> on Solana. The Receipts page in the app lists them.
        </P>
        <H2 id="cranks">Cranks</H2>
        <P>
          A crank is a task the rollup runs by itself on a timer. Parachute uses two kinds: one per market (<C>tick</C>, every 100&nbsp;ms) and one per armed perp trader (<C>check_orders</C>, every 100&nbsp;ms). On devnet the market cranks ran at about 10.8 calls a second. A program upgrade drops scheduled tasks, so the keeper restarts any crank that goes quiet.
        </P>
      </>
    ),
  },
  {
    href: "/docs/safety",
    title: "What keeps the money safe",
    group: "Design",
    lead: "Every guard between your USDC and a wrong payout, and what each one stops.",
    sections: [
      { id: "guards", title: "The guards" },
      { id: "keys", title: "Keys and signers" },
      { id: "limits", title: "Honest limits" },
    ],
    body: () => (
      <>
        <H2 id="guards">The guards</H2>
        <Table
          head={["Guard", "Stops"]}
          rows={[
            ["Two Pyth feeds must agree (Lazer in the rollup, Core on Solana)", "one bad or manipulated feed paying out a market"],
            ["2 seconds at or below the line across 5+ prices", "a single wick or stale print resolving a market"],
            ["Sales freeze on the first print at the line, on the same account the crank writes", "buying YES after the crash has started"],
            ["Every payout is reserved in the pool before YES is sold", "a market paying more than the pool holds"],
            ["Capacity per market", "one market taking on more risk than the pool can carry"],
            ["Feeds older than 10 s (Lazer) or 60 s (Core) are ignored", "settling on stale prices if a feed stops"],
            ["Magic Actions check the escrow PDA signed", "anyone calling settle_series, pay_out or settle_perps directly"],
            ["LP exits wait until every live market has settled", "LPs leaving the pool in the middle of a crash"],
            ["Perp profits are capped by reserved pool capital", "a run of winning trades draining the pool"],
            ["Prices hashed into a receipt on Solana", "anyone quietly changing a result afterwards"],
          ]}
        />
        <H2 id="keys">Keys and signers</H2>
        <List>
          <li>Your wallet signs once to open your account and once per deposit or withdrawal. Withdrawals only go to the wallet that owns the account.</li>
          <li>A session key signs trades in the rollup. It can trade, but it can't withdraw, and it expires after at most 7 days. You can revoke it any time.</li>
          <li>The admin key can open markets and set their terms. It can't resolve a market: only the watcher's two-feed check can.</li>
        </List>
        <H2 id="limits">Honest limits</H2>
        <Callout kind="warn" title="Devnet, test USDC">
          Parachute runs on devnet with a test USDC mint. It hasn't been audited. Both feeds come from Pyth's publishers, so they share a source even though they reach the program by separate paths.
        </Callout>
      </>
    ),
  },
  {
    href: "/docs/pricing",
    title: "Pricing",
    group: "Design",
    lead: "YES is priced as a one-touch option: the chance SOL ever reaches the line before expiry, not just where it ends.",
    sections: [
      { id: "formula", title: "The formula" },
      { id: "inputs", title: "Inputs" },
      { id: "check", title: "A check" },
    ],
    body: () => (
      <>
        <H2 id="formula">The formula</H2>
        <P>
          With no drift in log-price, the reflection principle gives the chance that SOL touches a line below the current price before time <em>T</em>:
        </P>
        <Code lang="one-touch">{`d     = ln(S / B)            S = SOL now, B = the line
σ√T   = volatility × √(years to expiry)
P     = erfc( d / (σ√T · √2) )`}</Code>
        <P>
          The program computes this in fixed point (<C>math.rs</C>) on every buy and sell, and the app runs the same code (<C>math.ts</C>) for quotes and charts.
        </P>
        <H2 id="inputs">Inputs</H2>
        <Table
          head={["Line", "Volatility", "Why"]}
          rows={[
            ["−10%", "70%", "close to SOL's realised volatility"],
            ["−20%", "85%", "crashes have fatter tails"],
            ["−30%", "100%", "deep tails are fatter still"],
          ]}
        />
        <H2 id="check">A check</H2>
        <P>SOL at $100, line at $90, 70% volatility, one week: the formula gives 27.7%. The program's unit tests check it against this closed form, and the app's version matches to the basis point.</P>
      </>
    ),
  },
  {
    href: "/docs/pool",
    title: "Pool & risk",
    group: "Design",
    lead: "One USDC pool backs every market and every perp. It sets aside what it could owe before it takes a trade.",
    sections: [
      { id: "reserve", title: "Fully reserved" },
      { id: "exits", title: "LP exits" },
      { id: "limits", title: "Honest limits" },
    ],
    body: () => (
      <>
        <Shot src="/docs/pool.jpg" caption="Pool: value, utilization, exposure per market, the perp book and the deposit panel." />
        <H2 id="reserve">Fully reserved</H2>
        <List>
          <li>Opening a market reserves its whole capacity: the most YES it could ever pay.</li>
          <li>The perp book has its own reserved capacity. Each open position also reserves its maximum profit (5× collateral), and opens are refused if that would go over.</li>
          <li>Sell-backs come out of premiums, never out of the reserve.</li>
        </List>
        <H2 id="exits">LP exits</H2>
        <P>
          An LP asks to leave with <C>lp_request_exit</C>. The exit waits until every market that was live at the time of the request has expired and settled, so nobody can pull liquidity out in the middle of a crash.
        </P>
        <H2 id="limits">Honest limits</H2>
        <Callout kind="warn" title="What's at risk">
          LP capital pays out in a crash. That's the job, and premiums, perp fees and funding are the pay. On devnet everything uses test USDC.
        </Callout>
      </>
    ),
  },
  {
    href: "/docs/architecture",
    title: "Architecture",
    group: "Developers",
    lead: "One Anchor program. Accounts that trade are delegated to the rollup; money and receipts stay on Solana.",
    sections: [
      { id: "accounts", title: "Accounts" },
      { id: "where", title: "What runs where" },
      { id: "actions", title: "Magic Actions" },
    ],
    body: () => (
      <>
        <H2 id="accounts">Accounts</H2>
        <Table
          head={["Account", "Seeds", "Lives", "Holds"]}
          rows={[
            [<C>Pool</C>, <C>pool</C>, "Solana", "LP shares, free and reserved USDC"],
            [<C>Series</C>, <C>series, id</C>, "Solana", "market terms and, after settlement, the receipt"],
            [<C>Watcher</C>, <C>watch, id</C>, "rollup", "live price state, sales, the touch"],
            [<C>Bank</C>, <C>bank, owner</C>, "Solana", "your USDC on Solana"],
            [<C>Ledger</C>, <C>ledger, owner</C>, "rollup", "your balance and YES positions"],
            [<C>PerpMarket</C>, <C>perp_v2</C>, "rollup", "open interest, funding index, net PnL"],
            [<C>Trader</C>, <C>trader_v3, owner</C>, "rollup", "your position, TP / SL, crank expiry"],
            [<C>Session</C>, <C>session, owner</C>, "Solana", "your session key and its expiry"],
          ]}
        />
        <H2 id="where">What runs where</H2>
        <Table
          head={["Solana", "Rollup"]}
          rows={[
            ["init_pool, create_series, lp_deposit, lp_exit", "tick, buy_cover, sell_cover, claim"],
            ["open_account, deposit, open_trader, open_session", "open_perp, close_perp, margin, set_orders"],
            ["delegate_* (hand accounts to the rollup)", "arm_trader, check_orders, liquidate"],
            ["settle_series, pay_out, settle_perps (Magic Actions)", "settle, withdraw, sync_perps (commit + action)"],
          ]}
        />
        <H2 id="actions">Magic Actions</H2>
        <P>
          A Magic Action is a Solana instruction that the rollup schedules to run when it commits. Parachute uses three: <C>settle_series</C> pays a market's winners from the pool and stores the receipt, <C>pay_out</C> sends a withdrawal from the vault, and <C>settle_perps</C> books the perp book's PnL into the pool.
        </P>
        <Callout title="They can't be called directly">
          Each action checks that the action escrow PDA signed, which only MagicBlock's delegation program can do after a real commit.
        </Callout>
      </>
    ),
  },
  {
    href: "/docs/program",
    title: "Program reference",
    group: "Developers",
    lead: `Program ${PROGRAM} on devnet, built for SBPF v3 with ephemeral-rollups-sdk.`,
    sections: [
      { id: "ids", title: "Addresses" },
      { id: "ix", title: "Instructions" },
      { id: "client", title: "Client" },
    ],
    body: () => (
      <>
        <H2 id="ids">Addresses</H2>
        <Table
          head={["", "Devnet"]}
          rows={[
            ["Program", <C>{PROGRAM}</C>],
            ["Rollup RPC", <C>https://devnet-as.magicblock.app</C>],
            ["Rollup validator", <C>MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57</C>],
            ["SOL feed (rollup)", <C>ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu</C>],
            ["Test USDC mint", <>PDA <C>usdc</C> of the program</>],
          ]}
        />
        <H2 id="ix">Instructions</H2>
        <H3>Markets</H3>
        <Table
          head={["Instruction", "Where", "Does"]}
          rows={[
            [<C>buy_cover(cover, max_premium)</C>, "rollup", "buys YES at the ask"],
            [<C>sell_cover(cover, min_refund)</C>, "rollup", "sells YES back at the bid"],
            [<C>claim</C>, "rollup", "credits a YES payout"],
            [<C>tick</C>, "rollup (crank)", "reads the oracle, tracks the touch"],
            [<C>settle</C>, "rollup → Solana", "commits the watcher, runs settle_series"],
          ]}
        />
        <H3>Perps</H3>
        <Table
          head={["Instruction", "Where", "Does"]}
          rows={[
            [<C>open_perp(side, collateral, size, limit)</C>, "rollup", "opens or adds to a position"],
            [<C>close_perp(bps, limit)</C>, "rollup", "closes bps / 10,000 of it"],
            [<C>margin(add, amount)</C>, "rollup", "adds or removes collateral"],
            [<C>set_orders(tp, sl)</C>, "rollup", "sets take-profit / stop-loss (0 clears)"],
            [<C>arm_trader(task_id)</C>, "rollup", "schedules check_orders every 100 ms for 7 days"],
            [<C>liquidate</C>, "rollup", "anyone can liquidate an underwater position"],
            [<C>sync_perps</C>, "rollup → Solana", "commits the book, runs settle_perps"],
          ]}
        />
        <H3>Sessions</H3>
        <Table
          head={["Instruction", "Where", "Does"]}
          rows={[
            [<C>open_session(key, duration_secs)</C>, "Solana", "names a session key, up to 7 days"],
            [<C>revoke_session</C>, "Solana", "ends it"],
          ]}
        />
        <H2 id="client">Client</H2>
        <P>
          Trades are sent to the rollup RPC with <C>skipPreflight</C>. Any instruction that takes a session also takes an <C>authority</C> (the signer) and an <C>owner</C> (the wallet); with no session, pass the program id for the optional session account and sign with the wallet.
        </P>
        <Code lang="ts">{`const c = new ParachuteClient(wallet);
c.session = sessionKeypair;               // optional: one-click trading
await c.sendEr([c.openPerpIx(SIDE_LONG, 50_000_000n, 250_000_000n)]);   // $50 at 5x
await c.sendEr([c.setOrdersIx(tp, sl)]);  // prices × 1e8
await c.sendEr([c.closePerpIx(0n, 5_000)]);   // close half`}</Code>
      </>
    ),
  },
  {
    href: "/docs/addresses",
    title: "Addresses",
    group: "Developers",
    lead: "Every devnet account Parachute uses. All program accounts are PDAs of the program.",
    sections: [
      { id: "core", title: "Program and pool" },
      { id: "feeds", title: "Price feeds" },
      { id: "markets", title: "Weekly markets" },
      { id: "infra", title: "MagicBlock" },
    ],
    body: () => (
      <>
        <H2 id="core">Program and pool</H2>
        <Table
          head={["Account", "Address"]}
          rows={[
            ["Program", <C>{PROGRAM}</C>],
            ["Test USDC mint", <C>7E9nWmX8orNsuY8zWXaCpZ5f2Rp7YLA5BykZ1mXMed9s</C>],
            [<>Pool (<C>pool</C>)</>, <C>3mLXStzGsTTsdJ2H2D7oDB5bMShRiiTVwyPu2ticPeqZ</C>],
            ["Pool vault (USDC)", <C>AYnuYCWFPL8giPxho8AGoDjHj4CphJtLKosUYzxvKKpc</C>],
            [<>Perp market (<C>perp_v2</C>)</>, <C>5hs9G8J7HPApA5FJCUGkaMW76z9bG3HJ4tRZHyUAvUZk</C>],
            [<>Perp vault (<C>perp_vault_v2</C>)</>, <C>3SKNrAKuAjJ1z81pQzTY1dxUd9VuXFUArfpjgGCrYtBq</C>],
          ]}
        />
        <H2 id="feeds">Price feeds</H2>
        <Table
          head={["Asset", "Pyth Lazer (in the rollup)", "Pyth Core push feed (Solana)"]}
          rows={[
            ["SOL", <C>ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu</C>, <C>7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE</C>],
            ["BTC", <C>71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr</C>, <C>4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo</C>],
            ["ETH", <C>5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG</C>, <C>42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC</C>],
          ]}
        />
        <H2 id="markets">Weekly markets</H2>
        <Table
          head={["Market", "Series account"]}
          rows={[
            ["#6 · SOL −10%", <C>3TCojso25UWxDZZVGFozeSdA4j1oH6Ljp6TbaKKTJgJN</C>],
            ["#7 · SOL −20%", <C>odq1N4g3vJPXMbTy5W4xngeuk53N3xLrDVWF7BQyJ3L</C>],
            ["#8 · SOL −30%", <C>5MaQQEW3kgvVswaEE93BrKr7kKZDGjyefMvEfXSnyHS5</C>],
            ["#17 · BTC −10%", <C>5HEULN23WjLnEWoqyKyfa3Kkt1hnXWBbJKHMNR1vxjwJ</C>],
            ["#18 · ETH −10%", <C>JBZdHLgEAZzU6gDBhFE4zBGQf1QztuKW7W2beeaN6f3h</C>],
          ]}
        />
        <P>Each market's watcher is the PDA <C>watch, id</C>. New weeks get new ids; the Receipts page lists them all.</P>
        <H2 id="infra">MagicBlock</H2>
        <Table
          head={["", "Address"]}
          rows={[
            ["Rollup RPC", <C>https://devnet-as.magicblock.app</C>],
            ["Rollup validator", <C>MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57</C>],
          ]}
        />
      </>
    ),
  },
  {
    href: "/docs/run",
    title: "Run it yourself",
    group: "Developers",
    lead: "Everything you need to build, deploy and operate Parachute on devnet.",
    sections: [
      { id: "app", title: "The app" },
      { id: "deploy", title: "Program" },
      { id: "ops", title: "Markets, perps, keeper" },
      { id: "tests", title: "Tests" },
    ],
    body: () => (
      <>
        <H2 id="app">The app</H2>
        <Code lang="bash">{`npm install
npm run dev        # landing at /, product at /app, docs at /docs`}</Code>
        <H2 id="deploy">Program</H2>
        <Code lang="bash">{`./scripts/deploy.sh     # SBPF v3 build + deploy (Agave 4.x CLI, platform-tools v1.53)
npx tsx scripts/setup.ts   # test USDC mint, pool, LP seed`}</Code>
        <H2 id="ops">Markets, perps, keeper</H2>
        <Code lang="bash">{`npx tsx scripts/series.ts weekly        # SOL −10/−20/−30%, 7 days, cranks started
npx tsx scripts/series.ts demo 40 30    # a −0.4% / 30-minute market for live demos
npx tsx scripts/perps.ts init 100000    # reserve $100k for SOL-PERP, delegate the book
npx tsx scripts/keeper.ts               # restarts cranks, settles ended markets, syncs perps`}</Code>
        <Callout kind="warn" title="After a program upgrade">
          An upgrade drops the rollup's scheduled tasks. The keeper notices quiet cranks and restarts them.
        </Callout>
        <H2 id="tests">Tests</H2>
        <Code lang="bash">{`cargo test -p parachute                 # pricing, funding, liquidation
npx tsx scripts/e2e.ts <id>              # account, deposit, buy, withdraw via Magic Action
npx tsx scripts/perps.ts e2e             # long, close, short, YES buy + sell-back, sync
npx tsx scripts/session-test.ts          # one-click trading, TP fired by the crank
npx tsx scripts/touchtest.ts 20 10       # crash path: touch, claim, settle on Solana`}</Code>
      </>
    ),
  },
  {
    href: "/docs/faq",
    title: "FAQ",
    group: "Developers",
    lead: "Short answers to the questions people ask first.",
    sections: [
      { id: "why-sol", title: "Why trigger on SOL?" },
      { id: "lose", title: "What can I lose?" },
      { id: "wick", title: "Can a wick trigger it?" },
      { id: "late", title: "Can someone buy after the crash?" },
      { id: "real", title: "Is this real money?" },
    ],
    body: () => (
      <>
        <H2 id="why-sol">Why trigger on SOL and not my memecoin?</H2>
        <P>Memecoin prices are thin and easy to push around, and most have no oracle. SOL is deep and liquid, and it explains about half of a memecoin's daily moves. Cover handles that half.</P>
        <H2 id="lose">What can I lose?</H2>
        <P>On cover or YES: the premium, nothing more. On a perp: your collateral, as on any perp exchange. A parachute can pay it back in a crash.</P>
        <H2 id="wick">Can a wick trigger it?</H2>
        <P>No. A touch needs 2 seconds and 5+ distinct prints at or below the line. Prints older than 10 seconds are ignored.</P>
        <H2 id="late">Can someone buy cover after the crash starts?</H2>
        <P>No. Sales freeze on the first print at or below the line, in the same account the crank writes to.</P>
        <H2 id="real">Is this real money?</H2>
        <P>Not yet. Parachute runs on Solana devnet with test USDC from the in-app faucet.</P>
      </>
    ),
  },
];
