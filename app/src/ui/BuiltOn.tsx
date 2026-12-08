// Landing-page strip: built on Solana, powered by MagicBlock, Pyth and Helius, each with its real logo.
const BASE = { name: "Solana", href: "https://solana.com", logo: "/solana.svg", what: "Settlement, the USDC vault and receipts" };
const POWERED = [
  { name: "MagicBlock", href: "https://www.magicblock.xyz", logo: "/magicblock.png", what: "Ephemeral Rollup: 100 ms price checks, instant trades" },
  { name: "Pyth ×2", href: "https://www.pyth.network", logo: "/pyth.png", what: "Two oracle feeds that must agree: Pyth Lazer in the rollup, Pyth Core on Solana" },
  { name: "Helius", href: "https://www.helius.dev", logo: "https://www.helius.dev/favicon.svg", what: "Solana RPC" },
];

const Item = ({ s }: { s: typeof BASE }) => (
  <a href={s.href} target="_blank" rel="noreferrer" title={`${s.name}: ${s.what}`}>
    <img src={s.logo} alt="" width={18} height={18} />
    <b>{s.name}</b>
  </a>
);

export function BuiltOn() {
  return (
    <div className="mb-badge built-on">
      <span className="bo-label">Built on</span>
      <Item s={BASE} />
      <span className="bo-label bo-sep">Powered by</span>
      {POWERED.map((s) => <Item key={s.name} s={s} />)}
    </div>
  );
}
