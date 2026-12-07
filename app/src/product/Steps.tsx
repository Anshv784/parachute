import type { Step } from "./actions";
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="steps-run">
      {steps.map((s, i) => (
        <li key={i} className={`sr sr-${s.state}`}>
          <span className="sr-dot">{s.state === "done" ? "✓" : s.state === "err" ? "!" : i + 1}</span>
          <span>{s.label}</span>
          <span className={`sr-where ${s.where}`}>{s.where === "rollup" ? "Instant" : "Solana"}</span>
        </li>
      ))}
    </ol>
  );
}
