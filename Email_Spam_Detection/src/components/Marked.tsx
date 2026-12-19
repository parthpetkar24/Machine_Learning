import type { CSSProperties } from "react";

type Props = { text: string; weights: Record<string, number> };

export default function Marked({ text, weights }: Props) {
  return (
    <p className="marked">
      {text.split(/([A-Za-z]+)/).map((part, i) => {
        const w = weights[part.toLowerCase()];
        if (i % 2 === 0 || w === undefined || Math.abs(w) < 0.08) return part;
        const dir = w > 0 ? "towards junk" : "towards the inbox";
        return (
          <mark
            key={i}
            className={w > 0 ? "spam" : "ham"}
            style={{ "--k": Math.min(1, Math.abs(w) / 0.45) } as CSSProperties}
            title={`${part.toLowerCase()}: pushes ${dir} (${w > 0 ? "+" : ""}${w.toFixed(2)})`}
          >
            {part}
          </mark>
        );
      })}
    </p>
  );
}
