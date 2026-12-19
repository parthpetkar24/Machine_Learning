import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { getMetrics, predict } from "./api";
import type { Metrics, Prediction } from "./api";
import Belt from "./components/Belt";
import Marked from "./components/Marked";
import { SAMPLES } from "./samples";
import { useCountUp } from "./useCountUp";

const MAX_CHARS = 20000;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function reasonsFor(result: Prediction | null, spam: boolean) {
  if (!result) return [];
  return Object.entries(result.contributions)
    .filter(([, w]) => (spam ? w > 0 : w < 0))
    .sort((a, b) => (spam ? b[1] - a[1] : a[1] - b[1]))
    .slice(0, 3)
    .map(([word]) => word);
}

export default function App() {
  const [text, setText] = useState(SAMPLES[0].text);
  const [threshold, setThreshold] = useState(0.5);
  const [result, setResult] = useState<Prediction | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nudge, setNudge] = useState(0);

  useEffect(() => {
    getMetrics().then(setMetrics).catch(e => setError((e as Error).message));
  }, []);

  useEffect(() => {
    if (!text.trim()) {
      setResult(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        setResult(await predict(text, ctrl.signal));
        setError("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text]);

  const probability = result && result.known_words > 0 ? result.spam_probability : null;
  const spam = probability !== null && probability >= threshold;
  const shown = useCountUp(probability === null ? null : probability * 100);
  const percent = probability === null ? null : Math.min(99, Math.max(1, Math.round(shown)));
  const reasons = useMemo(() => reasonsFor(result, spam), [result, spam]);

  let headline = "Safe to read.";
  let detail = reasons.length ? `Mostly thanks to: ${reasons.join(", ")}` : "";
  if (error) [headline, detail] = ["Backend is asleep.", error];
  else if (!text.trim()) [headline, detail] = ["Nothing to sort.", "Paste an email or pick a sample."];
  else if (!result) [headline, detail] = ["Reading...", ""];
  else if (probability === null) [headline, detail] = ["Never heard of those words.", "None of them are in the model's vocabulary."];
  else if (spam) [headline, detail] = ["Straight to junk.", `Mostly because of: ${reasons.join(", ")}`];

  const m = metrics;
  const spamTotal = m ? m.confusion.tp + m.confusion.fn : 0;
  const hamTotal = m ? m.confusion.tn + m.confusion.fp : 0;
  const addWord = (word: string) => setText(t => (t.trim() ? t.trimEnd() + " " : "") + word);

  return (
    <main>
      <section className="stage">
        <div className="top">
          <div className="titles">
            <h1>Spam or not?</h1>
            <p className="hint">Paste an email and watch it ride the belt. Past the flag, it goes in the bin.</p>
          </div>
          <div className={`ticket ${error ? "bad" : spam ? "junk" : "fine"} ${loading ? "busy" : ""}`} aria-live="polite">
            <p className="big">{headline}</p>
            {detail && <p className="small">{detail}</p>}
          </div>
        </div>
        <Belt
          percent={percent}
          probability={probability}
          threshold={threshold}
          spam={spam}
          running={loading}
          nudge={nudge}
          onPoke={() => setNudge(n => n + 1)}
        />
      </section>

      <div className="desk">
        <section className="sheet note">
          <h2>The email</h2>
          <div className="samples">
            {SAMPLES.map(s => (
              <button key={s.id} type="button" className={text === s.text ? "on" : ""} onClick={() => setText(s.text)}>{s.label}</button>
            ))}
            <button type="button" onClick={() => setText(pick(SAMPLES).text)}>Surprise me</button>
            <button type="button" className="quiet" onClick={() => setText("")}>Clear</button>
          </div>
          <textarea
            value={text}
            maxLength={MAX_CHARS}
            placeholder="Paste the whole email here, subject line and all."
            onChange={e => setText(e.target.value)}
            aria-label="Email text"
          />
          <label className="line">
            <span>Junk line <small>send it to the bin once it is this sure</small></span>
            <input type="range" min={0.05} max={0.95} step={0.05} value={threshold} onChange={e => setThreshold(Number(e.target.value))} />
            <output>{Math.round(threshold * 100)}%</output>
          </label>
        </section>

        <section className="sheet lens">
          <h2>What it noticed</h2>
          <p className="legend">
            <mark className="spam" style={{ "--k": 0.8 } as CSSProperties}>red</mark> pulls towards junk,{" "}
            <mark className="ham" style={{ "--k": 0.8 } as CSSProperties}>green</mark> pulls towards the inbox. Hover a word for its weight.
          </p>
          {result ? <Marked text={text} weights={result.contributions} /> : <p className="marked empty">Highlights show up here.</p>}
          {result && <p className="count">It knew {result.known_words} of the {result.total_words} words.</p>}
        </section>
      </div>

      {m && (
        <section className="words">
          <h2>Words it learned the hard way</h2>
          <p className="legend">Tap one to drop it into the email.</p>
          <div className="chips">
            {m.spam_words.map(w => <button key={w.word} type="button" className="chip spam" onClick={() => addWord(w.word)}>{w.word}</button>)}
          </div>
          <div className="chips">
            {m.ham_words.map(w => <button key={w.word} type="button" className="chip ham" onClick={() => addWord(w.word)}>{w.word}</button>)}
          </div>
        </section>
      )}

      {m && (
        <footer className="report">
          <p>
            On <b>{m.test_size}</b> emails it had never seen, the model was right <b>{pct(m.accuracy)}</b> of the time. It caught{" "}
            <b>{m.confusion.tp} of {spamTotal}</b> spam emails and wrongly flagged <b>{m.confusion.fp} of {hamTotal}</b> good ones.
          </p>
          <p className="fine">
            It learned from Enron-era mail and knows {m.vocab_size.toLocaleString()} words, so modern phishing and very short messages can slip through.
            Pull the junk line down to make it stricter.
          </p>
        </footer>
      )}
    </main>
  );
}
