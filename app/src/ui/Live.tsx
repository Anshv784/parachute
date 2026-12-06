import { useEffect, useRef, useState } from "react";

/** A number that flashes green / red when it moves, and eases to its new value. */
export function LiveNum({ value, digits = 3, prefix = "", className = "" }: { value: number; digits?: number; prefix?: string; className?: string }) {
  const [shown, setShown] = useState(value);
  const [dir, setDir] = useState<"" | "up" | "down">("");
  const prev = useRef(value);
  const raf = useRef(0);
  useEffect(() => {
    if (!value) return;
    const from = prev.current || value;
    if (value !== from) setDir(value > from ? "up" : "down");
    prev.current = value;
    const t0 = performance.now();
    cancelAnimationFrame(raf.current);
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 350);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(from + (value - from) * e);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    const off = setTimeout(() => setDir(""), 700);
    return () => clearTimeout(off);
  }, [value]);
  return <span className={`livenum ${dir} ${className}`}>{value ? prefix + shown.toFixed(digits) : "—"}</span>;
}
