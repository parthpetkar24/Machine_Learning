import type { CSSProperties } from "react";

type Props = { text: string; weights: Record<string, number> };

export default function Marked({ text, weights }: Props) {
  return (
    <p className="marked-box">
      {text.split(/([A-Za-z]+)/).map((part, i) => {
        const w = weights[part.toLowerCase()];
        if (i % 2 === 0 || w === undefined || Math.abs(w) < 0.06) return part;
        const dir = w > 0 ? "spam" : "legitimate";
        return (
          <mark
            key={i}
            className={w > 0 ? "term-spam" : "term-ham"}
            style={{ "--k": Math.min(1, Math.abs(w) / 0.45) } as CSSProperties}
            title={`${part.toLowerCase()}: ${w > 0 ? "+" : ""}${w.toFixed(3)} toward ${dir}`}
          >
            {part}
          </mark>
        );
      })}
    </p>
  );
}
