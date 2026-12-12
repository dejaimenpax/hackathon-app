import { useEffect, useState } from "react";

/** Texto que aparece palabra a palabra. */
export function Typewriter({ text, animate, onDone }: { text: string; animate: boolean; onDone?: () => void }) {
  const words = text.split(" ");
  const [n, setN] = useState(animate ? 0 : words.length);
  useEffect(() => {
    if (!animate) return;
    if (n >= words.length) { onDone?.(); return; }
    const t = setTimeout(() => setN((x) => x + 1), 28);
    return () => clearTimeout(t);
  }, [n, animate]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{words.slice(0, n).join(" ")}</>;
}
