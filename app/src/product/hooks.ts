import { useEffect, useState } from "react";
export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now() / 1000);
  useEffect(() => {
    const t = setInterval(() => setN(Date.now() / 1000), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}
