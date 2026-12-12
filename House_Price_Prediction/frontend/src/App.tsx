import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

type Home = {
  bedrooms: number;
  bathrooms: number;
  sqft_living: number;
  sqft_lot: number;
  floors: number;
  waterfront: boolean;
  view: number;
  condition: number;
  sqft_basement: number;
  yr_built: number;
  yr_renovated: number; // 0 = never
  statezip: string;
};

const START: Home = {
  bedrooms: 3, bathrooms: 2, sqft_living: 1800, sqft_lot: 6000, floors: 1,
  waterfront: false, view: 0, condition: 3, sqft_basement: 0,
  yr_built: 1985, yr_renovated: 0, statezip: "",
};

const INK = "#10303d";
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/* ---------- animated number for the sign ---------- */
function useCountUp(target: number | null) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (target === null) return;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 700);
      const cur = a + (target - a) * (1 - Math.pow(1 - p, 3));
      from.current = cur;
      setValue(cur);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

/* ---------- the house that reacts to every answer ---------- */
function Scene({ home, night, bounce, onSun, onHouse }: {
  home: Home; night: boolean; bounce: number; onSun: () => void; onHouse: () => void;
}) {
  const stories = clamp(Math.ceil(home.floors), 1, 3);
  const w = 130 + ((Math.min(home.sqft_living, 6000) - 400) / 5600) * 210;
  const cx = 330, ground = 290, sh = 60;
  const top = ground - stories * sh, left = cx - w / 2, right = cx + w / 2;
  const siding = ["#9a958c", "#b7ab8c", "#e3cf9e", "#f0bd6e", "#f7a45c"][home.condition - 1];
  const age = 2014 - (home.yr_renovated || home.yr_built);
  const roof = age > 60 ? "#5a4f55" : age > 25 ? "#8a4a3a" : "#2f7a80";
  const renovated = home.yr_renovated > 0;
  const lit = night ? "#ffd770" : "#d3ecf4";
  const doorX = right - 52;

  const windows: { x: number; y: number }[] = [];
  for (let s = 0; s < stories; s++) {
    const a = left + 14;
    const b = s === 0 ? doorX - 14 : right - 14;
    let n = clamp(Math.ceil(Math.max(home.bedrooms, 1) / stories), 1, 5);
    n = clamp(Math.min(n, Math.floor((b - a) / 36)), 1, 5);
    const slot = (b - a) / n;
    for (let i = 0; i < n; i++) windows.push({ x: a + slot * (i + 0.5) - 13, y: ground - (s + 1) * sh + 16 });
  }

  const trees = clamp(Math.round(home.sqft_lot / 12000), 0, 5);
  const treeXs = Array.from({ length: trees }, (_, i) => left - 34 - i * 40).filter(x => x > (home.waterfront ? 150 : 24));
  const mount = home.view * 24;
  const basementH = Math.min(40, (home.sqft_basement / 1500) * 40);

  return (
    <svg viewBox="0 0 600 360" className="scene" role="img"
      aria-label={`A ${stories}-story house with ${home.bedrooms} bedrooms`}
      strokeLinejoin="round" strokeLinecap="round">
      <rect width="600" height="360" fill={night ? "#16254a" : "#8ccfe0"} />
      {night && [[60,40],[150,90],[240,30],[420,70],[300,110],[560,120],[20,130]].map(([x, y], i) =>
        <circle key={i} cx={x} cy={y} r="2" fill="#fff" className="twinkle" style={{ animationDelay: `${i * 0.3}s` }} />)}

      <g onClick={onSun} className="sun" aria-label="Toggle day and night" role="button">
        {night ? (<>
          <circle cx="520" cy="62" r="28" fill="#f6f1d0" stroke={INK} strokeWidth="3" />
          <circle cx="532" cy="54" r="24" fill="#16254a" />
        </>) : (<>
          <g className="rays" stroke={INK} strokeWidth="3">
            {Array.from({ length: 10 }, (_, i) => (
              <line key={i} x1="520" y1="22" x2="520" y2="10" transform={`rotate(${i * 36} 520 62)`} />))}
          </g>
          <circle cx="520" cy="62" r="28" fill="#ffd23f" stroke={INK} strokeWidth="3" />
        </>)}
      </g>

      {!night && <g className="cloud" fill="#fff" stroke={INK} strokeWidth="3">
        <path d="M80 80 q0 -22 24 -22 q10 -18 32 -8 q24 -4 26 18 q18 2 14 18 h-92 q-10 0 -4 -6z" />
      </g>}

      {mount > 0 && <path d={`M0 ${ground} L80 ${ground - mount * .8} L170 ${ground - mount * .35} L270 ${ground - mount} L370 ${ground - mount * .45} L470 ${ground - mount * .9} L600 ${ground - mount * .4} V${ground}Z`}
        fill={night ? "#2a3c63" : "#7ea6b8"} stroke={INK} strokeWidth="3" />}

      <rect y={ground} width="600" height="70" fill={night ? "#2c5a38" : "#5aa55b"} stroke={INK} strokeWidth="3" />

      {home.waterfront && (<g>
        <clipPath id="pond"><rect x="0" y={ground + 4} width="130" height="70" /></clipPath>
        <g clipPath="url(#pond)">
          <rect x="0" y={ground + 4} width="130" height="70" fill="#3f8fb0" />
          <path className="waves" d={`M-30 ${ground + 14} q15 -9 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0`} fill="none" stroke="#bfe6f2" strokeWidth="3" />
          <path className="waves slow" d={`M-30 ${ground + 36} q15 -9 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0`} fill="none" stroke="#bfe6f2" strokeWidth="3" />
        </g>
        <g className="boat"><path d={`M44 ${ground + 24} h40 l-8 10 h-24z`} fill="#c4472d" stroke={INK} strokeWidth="3" />
          <path d={`M64 ${ground + 24} v-26 l18 22z`} fill="#fff" stroke={INK} strokeWidth="3" /></g>
      </g>)}

      {basementH > 0 && <g><rect x={left + 8} y={ground} width={w - 16} height={basementH} fill="#5b5b66" stroke={INK} strokeWidth="3" />
        <rect x={cx - 14} y={ground + 8} width="28" height={Math.max(8, basementH - 16)} fill={lit} stroke={INK} strokeWidth="2" /></g>}

      {treeXs.map((x, i) => (<g key={i}>
        <rect x={x - 4} y={ground - 22} width="8" height="26" fill="#7a4e2d" stroke={INK} strokeWidth="3" />
        <circle cx={x} cy={ground - 38} r="20" fill={night ? "#2f6b3f" : "#3d8c48"} stroke={INK} strokeWidth="3" /></g>))}

      <g key={bounce} className={bounce ? "thump" : ""} onClick={onHouse} style={{ cursor: "pointer" }}>
        {home.bathrooms >= 2.5 && <rect x={left + w * 0.68} y={top - 62} width="18" height="44" fill="#a4553b" stroke={INK} strokeWidth="3" />}
        <rect x={left} y={top} width={w} height={stories * sh} fill={siding} stroke={INK} strokeWidth="3" />
        <polygon points={`${left - 14},${top} ${cx},${top - 60} ${right + 14},${top}`} fill={roof} stroke={INK} strokeWidth="3" />
        {age > 60 && [0.3, 0.55, 0.72].map((f, i) => <circle key={i} cx={left + w * f} cy={top - 12 - i * 3} r="5" fill="#6f8f4e" />)}
        {home.condition <= 2 && <path d={`M${left + 20} ${top + 4} l8 14 l-6 10 l9 14 M${right - 30} ${top + 10} l-7 12 l8 11`} fill="none" stroke={INK} strokeWidth="2" />}
        {stories > 1 && Array.from({ length: stories - 1 }, (_, i) => <line key={i} x1={left} x2={right} y1={top + (i + 1) * sh} y2={top + (i + 1) * sh} stroke={INK} strokeWidth="2" />)}
        {windows.map((p, i) => (<g key={i}>
          {renovated && <><rect x={p.x - 9} y={p.y} width="7" height="28" fill="#c4472d" stroke={INK} strokeWidth="2" />
            <rect x={p.x + 28} y={p.y} width="7" height="28" fill="#c4472d" stroke={INK} strokeWidth="2" /></>}
          <rect x={p.x} y={p.y} width="26" height="28" fill={lit} stroke={INK} strokeWidth="3" />
          <path d={`M${p.x + 13} ${p.y} v28 M${p.x} ${p.y + 14} h26`} stroke={INK} strokeWidth="2" />
        </g>))}
        <rect x={doorX - 14} y={ground - 46} width="28" height="46" fill="#c4472d" stroke={INK} strokeWidth="3" />
        <circle cx={doorX + 7} cy={ground - 22} r="2.5" fill="#ffd23f" />
        {home.condition === 5 && [[left - 6, top - 14], [right + 4, top + 12], [cx, top - 74]].map(([x, y], i) => (
          <path key={i} className="twinkle" style={{ animationDelay: `${i * 0.4}s` }} d={`M${x} ${y - 9} l3 6 l6 3 l-6 3 l-3 6 l-3 -6 l-6 -3 l6 -3z`} fill="#fff7b0" stroke={INK} strokeWidth="1.5" />))}
      </g>
    </svg>
  );
}

/* ---------- a slider row on the notebook page ---------- */
function Dial(props: {
  label: string; note?: string; value: number; min: number; max: number; step?: number;
  fmt?: (n: number) => string; onChange: (n: number) => void;
}) {
  const { label, note, value, min, max, step = 1, fmt, onChange } = props;
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="row">
      <span className="lab">{label}{note && <small>{note}</small>}</span>
      <input type="range" min={min} max={max} step={step} value={value}
        style={{ "--pct": `${pct}%` } as CSSProperties}
        onChange={e => onChange(Number(e.target.value))} />
      <output>{fmt ? fmt(value) : value}</output>
    </label>
  );
}

const VIEWS = ["No view", "Glimpse", "Decent", "Nice", "Postcard"];
const CONDITIONS = ["Rough", "Tired", "Fine", "Good", "Mint"];

export default function App() {
  const [home, setHome] = useState<Home>(START);
  const [zips, setZips] = useState<string[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [err, setErr] = useState<number>(0);
  const [errorText, setErrorText] = useState("");
  const [typical, setTypical] = useState(0);
  const [loading, setLoading] = useState(false);
  const [night, setNight] = useState(false);
  const [bounce, setBounce] = useState(0);
  const shown = useCountUp(price);

  const update = (patch: Partial<Home>) =>
    setHome(h => {
      const n = { ...h, ...patch };
      n.sqft_basement = Math.min(n.sqft_basement, Math.max(0, n.sqft_living - 200));
      if (n.yr_renovated) n.yr_renovated = clamp(n.yr_renovated, n.yr_built, 2014);
      return n;
    });

  useEffect(() => {
    fetch("/api/zipcodes")
      .then(r => r.json())
      .then((d: { zipcodes: string[] }) => {
        setZips(d.zipcodes);
        setHome(h => ({ ...h, statezip: d.zipcodes.includes("WA 98103") ? "WA 98103" : d.zipcodes[0] }));
      })
      .catch(() => { setErrorText("Can't reach the backend. Start it with: uvicorn backend.main:app --reload"); setErr(e => e + 1); });
  }, []);

  // ask the model whenever an answer changes (after a short pause)
  useEffect(() => {
    if (!home.statezip) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/predict", {
          method: "POST", signal: ctrl.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...home, waterfront: home.waterfront ? 1 : 0 }),
        });
        if (!res.ok) throw new Error(`The model said no (${res.status}). Check the values and try again.`);
        const d = (await res.json()) as { price: number; typical_error: number };
        setPrice(d.price); setTypical(d.typical_error); setErrorText("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setErrorText((e as Error).message || "Backend is not answering."); setErr(n => n + 1); }
      } finally { if (!ctrl.signal.aborted) setLoading(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [home]);

  const dice = () => {
    const living = pick([900, 1200, 1600, 2000, 2600, 3400, 4500]);
    const built = pick([1912, 1930, 1955, 1978, 1994, 2006, 2013]);
    setHome({
      bedrooms: pick([1, 2, 3, 4, 5]), bathrooms: pick([1, 1.5, 2, 2.5, 3.5]), sqft_living: living,
      sqft_lot: pick([2500, 5000, 8000, 15000, 40000]), floors: pick([1, 1.5, 2, 3]),
      waterfront: Math.random() < 0.25, view: pick([0, 0, 1, 2, 3, 4]), condition: pick([1, 2, 3, 4, 5]),
      sqft_basement: Math.random() < 0.4 ? Math.round(living / 4 / 50) * 50 : 0,
      yr_built: built, yr_renovated: Math.random() < 0.3 ? clamp(built + pick([20, 35, 50]), built, 2014) : 0,
      statezip: pick(zips.length ? zips : [home.statezip]),
    });
  };

  return (
    <main>
      <section className="stage">
        <h1>What's your house worth?</h1>
        <p className="hint">Slide things around and the house changes. Tap the sun, the house, the sign.</p>
        <Scene home={home} night={night} bounce={bounce} onSun={() => setNight(n => !n)} onHouse={() => setBounce(b => b + 1)} />

        <div className={`sign ${loading ? "swing" : ""} ${errorText ? "broken" : ""}`} key={err}>
          <div className="board">
            {errorText ? (
              <p className="oops">{errorText}</p>
            ) : (
              <>
                <p className="small">The model says</p>
                <p className="price" aria-live="polite">{price === null ? "…" : money(shown)}</p>
                <p className="small">usually off by about {money(typical || 88000)}</p>
              </>
            )}
          </div>
          <div className="post" />
        </div>
      </section>

      <form className="paper" onSubmit={e => e.preventDefault()}>
        <div className="intro">
          <h2>Fill in the details</h2>
          <p>Prices come from Seattle-area sales in 2014, so think dollars from back then.</p>
        </div>

        <div className="cols">
          <fieldset>
            <legend>The house</legend>
            <Dial label="Bedrooms" value={home.bedrooms} min={0} max={8} onChange={n => update({ bedrooms: n })} />
            <Dial label="Bathrooms" value={home.bathrooms} min={0.5} max={6} step={0.25} onChange={n => update({ bathrooms: n })} />
            <Dial label="Living area" value={home.sqft_living} min={400} max={8000} step={50} fmt={n => `${n.toLocaleString()} sqft`} onChange={n => update({ sqft_living: n })} />
            <Dial label="Floors" value={home.floors} min={1} max={3} step={0.5} onChange={n => update({ floors: n })} />
            <Dial label="Basement" note="0 means none" value={home.sqft_basement} min={0} max={3000} step={50} fmt={n => (n ? `${n.toLocaleString()} sqft` : "none")} onChange={n => update({ sqft_basement: n })} />
          </fieldset>

          <fieldset>
            <legend>The land and the age</legend>
            <Dial label="Lot size" value={home.sqft_lot} min={1000} max={60000} step={500} fmt={n => `${n.toLocaleString()} sqft`} onChange={n => update({ sqft_lot: n })} />
            <Dial label="Year built" value={home.yr_built} min={1900} max={2014} onChange={n => update({ yr_built: n })} />
            <Dial label="Condition" value={home.condition} min={1} max={5} fmt={n => CONDITIONS[n - 1]} onChange={n => update({ condition: n })} />
            <Dial label="View" value={home.view} min={0} max={4} fmt={n => VIEWS[n]} onChange={n => update({ view: n })} />
            <div className="row stamps">
              <span className="lab">Extras</span>
              <button type="button" className={home.waterfront ? "on" : ""} aria-pressed={home.waterfront} onClick={() => update({ waterfront: !home.waterfront })}>On the water</button>
              <button type="button" className={home.yr_renovated ? "on" : ""} aria-pressed={home.yr_renovated > 0}
                onClick={() => update({ yr_renovated: home.yr_renovated ? 0 : clamp(home.yr_built + 30, home.yr_built, 2014) })}>Renovated</button>
            </div>
            {home.yr_renovated > 0 && (
              <Dial label="Renovated in" value={home.yr_renovated} min={home.yr_built} max={2014} onChange={n => update({ yr_renovated: n })} />
            )}
          </fieldset>
        </div>

        <div className="foot">
          <label className="zip">Where is it?
            <select value={home.statezip} onChange={e => update({ statezip: e.target.value })}>
              {zips.map(z => <option key={z}>{z}</option>)}
            </select>
          </label>
          <button type="button" className="dice" onClick={dice}>Surprise me</button>
          <button type="button" className="reset" onClick={() => setHome(h => ({ ...START, statezip: h.statezip }))}>Start over</button>
        </div>
      </form>
    </main>
  );
}
