/** Docs diagrams, drawn in SVG so they stay sharp and follow the theme. */

const T = { cream: "#fff1e0", muted: "#a99d90", faint: "#6e655d", line: "rgba(255,233,207,.16)", canopy: "#ff5b24", neg: "#ff5d6c", pos: "#3ed69a", gold: "#e0aa45", panel: "#17131d" };

function Box({ x, y, w, h, title, sub, tone = "base" }: { x: number; y: number; w: number; h: number; title: string; sub?: string; tone?: "base" | "hot" | "pos" | "neg" }) {
  const stroke = tone === "hot" ? T.canopy : tone === "pos" ? T.pos : tone === "neg" ? T.neg : T.line;
  const fill = tone === "hot" ? "rgba(255,91,36,.08)" : tone === "pos" ? "rgba(62,214,154,.07)" : tone === "neg" ? "rgba(255,93,108,.07)" : T.panel;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={fill} stroke={stroke} />
      <text x={x + 14} y={y + (sub ? 24 : h / 2 + 5)} fill={T.cream} fontSize={14} fontWeight={600}>
        {title}
      </text>
      {sub && (
        <text x={x + 14} y={y + 43} fill={T.muted} fontSize={12}>
          {sub}
        </text>
      )}
    </g>
  );
}
const Arrow = ({ d, color = T.muted, dash }: { d: string; color?: string; dash?: boolean }) => <path d={d} fill="none" stroke={color} strokeWidth={1.4} strokeDasharray={dash ? "4 4" : undefined} markerEnd="url(#ah)" />;
const Defs = () => (
  <defs>
    <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 10 5 0 10z" fill={T.muted} />
    </marker>
  </defs>
);
const Label = ({ x, y, children, color = T.muted, anchor = "start" }: { x: number; y: number; children: string; color?: string; anchor?: "start" | "middle" | "end" }) => (
  <text x={x} y={y} fill={color} fontSize={11.5} fontFamily="JetBrains Mono, monospace" textAnchor={anchor}>
    {children}
  </text>
);

export function SystemDiagram() {
  return (
    <svg viewBox="0 0 900 440" className="d-svg" role="img" aria-label="Parachute architecture: rollup and Solana">
      <Defs />
      <rect x={10} y={10} width={500} height={420} rx={18} fill="none" stroke={T.canopy} strokeDasharray="5 5" strokeOpacity={0.5} />
      <Label x={28} y={34} color={T.canopy}>
        MAGICBLOCK EPHEMERAL ROLLUP · ~10 ms blocks
      </Label>
      <Box x={30} y={52} w={210} h={56} title="Session key" sub="signs trades, no popup" />
      <Box x={280} y={52} w={210} h={56} title="Price feeds" sub="Pyth Lazer + Pyth Core" />
      <Box x={30} y={150} w={210} h={64} title="Trader (per wallet)" sub="crank: TP / SL / liquidation" tone="hot" />
      <Box x={280} y={150} w={210} h={64} title="Watcher (per market)" sub="crank checks price every 100 ms" tone="hot" />
      <Box x={30} y={256} w={210} h={56} title="Perp book" sub="OI, funding index, PnL" />
      <Box x={280} y={256} w={210} h={56} title="Ledger" sub="balance + YES positions" />
      <Arrow d="M110 108 V148" dash />
      <Arrow d="M300 108 C 260 126, 200 126, 180 148" />
      <Arrow d="M385 108 V148" />
      <Arrow d="M240 182 H278" dash />
      <Arrow d="M135 214 V254" />
      <Arrow d="M385 214 V254" />
      <Label x={40} y={400}>buy · sell · open · close · orders</Label>
      <Label x={40} y={418}>all inside the rollup, ~0.3–0.8 s each</Label>

      <rect x={590} y={10} width={300} height={420} rx={18} fill="none" stroke={T.line} />
      <Label x={608} y={34}>SOLANA</Label>
      <Label x={610} y={74}>Magic Actions: base-layer</Label>
      <Label x={610} y={92}>instructions that run when</Label>
      <Label x={610} y={110}>the rollup commits</Label>
      <Box x={610} y={150} w={260} h={64} title="Series receipt" sub="low, high, touch time, hash chain" tone="pos" />
      <Box x={610} y={256} w={260} h={56} title="Your bank (USDC)" sub="deposit / withdraw" />
      <Box x={610} y={330} w={260} h={56} title="Pool vault (USDC)" sub="LP capital, fully reserved" />
      <Arrow d="M492 182 H608" color={T.pos} />
      <Label x={502} y={174} color={T.pos}>
        settle_series
      </Label>
      <Arrow d="M492 284 H608" color={T.pos} />
      <Label x={516} y={276} color={T.pos}>
        pay_out
      </Label>
      <Arrow d="M135 312 V358 H608" color={T.pos} />
      <Label x={420} y={350} color={T.pos}>
        settle_perps
      </Label>
    </svg>
  );
}

/** Why a wick doesn't count: a touch needs 2 s and 5+ prints at or below the line. */
export function TouchDiagram() {
  const line = 150;
  const wick = "M20 70 L80 80 L120 74 L160 92 L176 168 L184 96 L230 104 L280 112 L330 120 L380 140";
  const real = "M380 140 L410 156 L430 162 L450 158 L470 166 L490 160 L510 164 L540 150 L580 138 L640 130 L700 126 L780 120";
  const prints = [410, 430, 450, 470, 490, 510].map((x, i) => ({ x, y: [156, 162, 158, 166, 160, 164][i] }));
  return (
    <svg viewBox="0 0 800 230" className="d-svg" role="img" aria-label="A wick versus a confirmed touch">
      <line x1={10} x2={790} y1={line} y2={line} stroke={T.neg} strokeDasharray="6 5" />
      <Label x={14} y={line - 8} color={T.neg}>
        THE LINE · SOL −10%
      </Label>
      <path d={wick} fill="none" stroke={T.cream} strokeWidth={2} />
      <path d={real} fill="none" stroke={T.cream} strokeWidth={2} />
      <circle cx={176} cy={168} r={5} fill="none" stroke={T.gold} />
      <Label x={150} y={196} color={T.gold}>
        1 print, 0.2 s: ignored
      </Label>
      <rect x={405} y={line} width={110} height={30} fill="rgba(62,214,154,.12)" />
      {prints.map((p) => (
        <circle key={p.x} cx={p.x} cy={p.y} r={3.5} fill={T.pos} />
      ))}
      <Label x={404} y={212} color={T.pos}>
        6 prints over 2.1 s: TOUCH
      </Label>
      <Label x={560} y={60}>sales froze at the first print</Label>
      <Label x={560} y={76}>at or below the line, before the</Label>
      <Label x={560} y={92}>touch was even confirmed</Label>
      <Arrow d="M555 72 C 470 80, 420 110, 412 148" />
    </svg>
  );
}

/** Long + parachute: the crash line sits above the long's liquidation price. */
export function ChuteDiagram() {
  return (
    <svg viewBox="0 0 800 240" className="d-svg" role="img" aria-label="A long with a parachute above its liquidation">
      <line x1={20} x2={780} y1={50} y2={50} stroke={T.cream} strokeOpacity={0.5} />
      <Label x={24} y={42}>ENTRY $60.00 · LONG 5×</Label>
      <line x1={20} x2={780} y1={120} y2={120} stroke={T.gold} strokeDasharray="6 5" />
      <Label x={24} y={112} color={T.gold}>
        CRASH LINE $54.00 (−10%) · YES PAYS $1 EACH
      </Label>
      <line x1={20} x2={780} y1={170} y2={170} stroke={T.neg} />
      <Label x={24} y={162} color={T.neg}>
        LIQUIDATION $48.64 · WITHOUT COVER, THE MARGIN IS GONE
      </Label>
      <path d="M40 50 L140 60 L220 74 L300 100 L360 122 L420 160 L470 180 L540 150 L620 110 L700 80 L770 70" fill="none" stroke={T.cream} strokeWidth={2} />
      <circle cx={364} cy={124} r={6} fill={T.pos} />
      <Label x={378} y={210} color={T.pos}>
        the market pays here, before the perp liquidates
      </Label>
      <Arrow d="M380 200 C 372 180, 366 150, 364 132" color={T.pos} />
    </svg>
  );
}
