const LEFT = 178;
const SPAN = 244;
const BASE = 232;
const at = (p: number) => LEFT + p * SPAN;

type Props = {
  percent: number | null;
  probability: number | null;
  threshold: number;
  spam: boolean;
  running: boolean;
  nudge: number;
  onPoke: () => void;
};

export default function Belt({ percent, probability, threshold, spam, running, nudge, onPoke }: Props) {
  const known = probability !== null && percent !== null;
  const x = at(known ? probability : 0.5);
  const flag = at(threshold);

  return (
    <svg viewBox="0 0 600 320" className="scene" role="img" aria-label="A conveyor belt carrying an envelope towards the inbox or the junk bin">
      <rect width="600" height="320" fill="#f4e8cb" />

      <g>
        <circle cx="300" cy="56" r="24" fill="#fffdf6" stroke="#1b2234" strokeWidth="3" />
        <line className="hand slow" x1="300" y1="56" x2="300" y2="43" stroke="#1b2234" strokeWidth="3" strokeLinecap="round" />
        <line className="hand" x1="300" y1="56" x2="300" y2="38" stroke="#d1402b" strokeWidth="2" strokeLinecap="round" />
      </g>

      <rect y="272" width="600" height="48" fill="#c79a66" stroke="#1b2234" strokeWidth="3" />

      <g>
        <rect x="18" y="196" width="104" height="76" rx="4" fill="#2f8f5b" stroke="#1b2234" strokeWidth="3" />
        <rect x="26" y="204" width="88" height="14" fill="#1f6a42" stroke="#1b2234" strokeWidth="2" />
        <g key={known && !spam ? nudge + "k" : "idle"} className={known && !spam ? "hop" : ""}>
          <rect x="36" y="180" width="30" height="26" fill="#fffdf6" stroke="#1b2234" strokeWidth="2.5" transform="rotate(-8 51 193)" />
          <rect x="62" y="176" width="32" height="30" fill="#fffdf6" stroke="#1b2234" strokeWidth="2.5" transform="rotate(5 78 191)" />
        </g>
        <text x="70" y="256" textAnchor="middle" className="label" fill="#fffdf6" fontSize="20">INBOX</text>
      </g>

      <g>
        <path d="M488 206 L582 206 L574 272 L496 272 Z" fill="#8b94a6" stroke="#1b2234" strokeWidth="3" />
        <path d="M512 214 L516 266 M535 214 V266 M558 214 L554 266" stroke="#1b2234" strokeWidth="2" fill="none" />
        <rect className={`lid ${known && spam ? "open" : ""}`} x="482" y="194" width="106" height="12" rx="3" fill="#6c7487" stroke="#1b2234" strokeWidth="3" />
        <text x="535" y="250" textAnchor="middle" className="label" fill="#fffdf6" fontSize="18">JUNK</text>
      </g>

      <rect x="170" y="254" width="10" height="20" fill="#1b2234" />
      <rect x="420" y="254" width="10" height="20" fill="#1b2234" />
      <rect x="130" y="232" width="340" height="24" rx="12" fill="#39435a" stroke="#1b2234" strokeWidth="3" />
      <line className={`dash ${running ? "go" : ""}`} x1="146" y1="246" x2="454" y2="246" stroke="#f1c94b" strokeWidth="3" strokeDasharray="10 16" />
      <circle cx="142" cy="244" r="10" fill="#9aa3b5" stroke="#1b2234" strokeWidth="3" />
      <circle cx="458" cy="244" r="10" fill="#9aa3b5" stroke="#1b2234" strokeWidth="3" />
      <rect x="138" y="232" width={Math.max(0, flag - 138)} height="6" fill="#2f8f5b" />
      <rect x={flag} y="232" width={Math.max(0, 462 - flag)} height="6" fill="#d1402b" />

      <line x1={flag} y1="200" x2={flag} y2="232" stroke="#1b2234" strokeWidth="3" />
      <polygon points={`${flag},200 ${flag + 26},208 ${flag},216`} fill="#d1402b" stroke="#1b2234" strokeWidth="2.5" strokeLinejoin="round" />
      <line x1={flag} y1="256" x2={flag} y2="280" stroke="#1b2234" strokeWidth="2" strokeDasharray="3 3" />
      <text x={flag} y="298" textAnchor="middle" className="note-text" fontSize="15" fill="#1b2234">junk line</text>

      <g className="envelope" style={{ transform: `translate(${x}px, ${BASE}px)`, opacity: known ? 1 : 0.65 }} onClick={onPoke}>
        <g key={nudge} className={nudge ? "shake" : ""}>
          <g style={{ transform: `rotate(${known && spam ? 5 : -2}deg)`, transition: "transform .6s" }}>
            <rect x="-38" y="-44" width="76" height="44" fill="#fffdf6" stroke="#1b2234" strokeWidth="3" />
            <rect x="-33" y="-39" width="66" height="34" fill="none" stroke="#d1402b" strokeWidth="3" strokeDasharray="8 8" />
            <rect x="-33" y="-39" width="66" height="34" fill="none" stroke="#2a5fa8" strokeWidth="3" strokeDasharray="8 8" strokeDashoffset="8" />
            <path d="M-38 -44 L0 -20 L38 -44" fill="none" stroke="#1b2234" strokeWidth="2.5" strokeLinejoin="round" />
            {known && (
              <g key={spam ? "s" : "h"} className="stamp">
                <g transform="translate(0 -20) rotate(-12)">
                  <rect x="-31" y="-13" width="62" height="26" rx="4" fill="#fffdf6" stroke={spam ? "#d1402b" : "#2f8f5b"} strokeWidth="3" />
                  <text y="6" textAnchor="middle" className="label" fontSize="17" fill={spam ? "#d1402b" : "#2f8f5b"}>{spam ? "SPAM" : "KEEP"}</text>
                </g>
              </g>
            )}
          </g>
          <g transform="translate(0 -66)">
            <path d="M-6 8 L0 16 L6 8 Z" fill="#fffdf6" stroke="#1b2234" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="-30" y="-14" width="60" height="24" rx="12" fill="#fffdf6" stroke="#1b2234" strokeWidth="3" />
            <path d="M-5 9 H5" stroke="#fffdf6" strokeWidth="4" />
            <text y="4" textAnchor="middle" className="label" fontSize="15" fill="#1b2234">{known ? `${percent}%` : "?"}</text>
          </g>
        </g>
      </g>
    </svg>
  );
}
