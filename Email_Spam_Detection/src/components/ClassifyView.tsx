import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { classifyEml, predict } from "../api";
import type { Metrics, Prediction } from "../api";
import { SAMPLES } from "../samples";
import Marked from "./Marked";
import ProbabilityBar from "./ProbabilityBar";

const MAX_CHARS = 20_000;

type Props = {
  metrics: Metrics | null;
  threshold: number;
  onThresholdChange: (value: number) => void;
};

export default function ClassifyView({ metrics, threshold, onThresholdChange }: Props) {
  const [text, setText] = useState(SAMPLES[0].text);
  const [result, setResult] = useState<Prediction | null>(null);
  const [resultTab, setResultTab] = useState<"highlight" | "weights">("highlight");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadedName, setUploadedName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!text.trim()) {
      setResult(null);
      setError("");
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await predict(text, threshold, ctrl.signal);
        setResult(res);
        setError("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text, threshold]);

  const runNow = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const res = await predict(text, threshold);
      setResult(res);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const onFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = await classifyEml(raw, threshold);
      setUploadedName(file.name);
      setText(parsed.analyzed_text);
      setError("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      e.target.value = "";
    }
  };

  const probability = result && result.known_words > 0 ? result.spam_probability : null;
  const isSpam = probability !== null && probability >= threshold;

  const sortedTerms = useMemo(() => {
    if (!result) return [];
    return Object.entries(result.contributions)
      .map(([word, weight]) => ({ word, weight }))
      .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
      .slice(0, 18);
  }, [result]);

  const maxAbsWeight = useMemo(
    () => Math.max(0.01, ...sortedTerms.map((t) => Math.abs(t.weight))),
    [sortedTerms]
  );

  let verdictClass = "neutral";
  let verdictHeading = "Ready to classify";
  let verdictDesc = "Paste raw message content or import an .eml file to evaluate it.";
  if (error) {
    verdictHeading = "Request failed";
    verdictDesc = error;
  } else if (!text.trim()) {
    verdictHeading = "No message content";
    verdictDesc = "Enter an email body or select a sample message on the left.";
  } else if (!result) {
    verdictHeading = "Evaluating…";
    verdictDesc = "";
  } else if (probability === null) {
    verdictHeading = "Insufficient vocabulary match";
    verdictDesc = "None of the words in this message exist in the 3,000-term model vocabulary.";
  } else if (isSpam) {
    verdictClass = "spam";
    verdictHeading = "Flagged as Spam";
    verdictDesc = `Exceeds the ${Math.round(threshold * 100)}% decision threshold based on ${result.known_words} matched of ${result.total_words} tokens.`;
  } else {
    verdictClass = "ham";
    verdictHeading = "Legitimate (Not Spam)";
    verdictDesc = `Below the ${Math.round(threshold * 100)}% decision threshold based on ${result.known_words} matched of ${result.total_words} tokens.`;
  }

  const insertWord = (word: string) => {
    setUploadedName("");
    setText((prev) => (prev.trim() ? prev.trimEnd() + " " : "") + word);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Message Classifier</h1>
          <p className="page-subtitle">
            Inspect raw email text or import an <span className="mono">.eml</span> file to score spam probability and term contributions.
          </p>
        </div>
        <div className="toolbar-group">
          <input
            ref={fileRef}
            type="file"
            accept=".eml,.txt,message/rfc822"
            style={{ display: "none" }}
            onChange={onFilePick}
          />
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            Import .eml file
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="classify-grid">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Input Message</h2>
            <div className="toolbar-group">
              <select
                className="select select-sm"
                aria-label="Load sample message"
                value={SAMPLES.find((s) => s.text === text)?.id ?? ""}
                onChange={(e) => {
                  const found = SAMPLES.find((s) => s.id === e.target.value);
                  if (found) {
                    setUploadedName("");
                    setText(found.text);
                  }
                }}
              >
                <option value="">Load sample…</option>
                {SAMPLES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setUploadedName("");
                  setText("");
                }}
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            className="editor-textarea"
            value={text}
            maxLength={MAX_CHARS}
            placeholder="Subject: ...&#10;&#10;Paste full email content here."
            onChange={(e) => {
              setUploadedName("");
              setText(e.target.value);
            }}
            aria-label="Email text"
          />

          <div className="panel-footer">
            <label className="threshold-control">
              <span>Decision threshold</span>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={threshold}
                onChange={(e) => onThresholdChange(Number(e.target.value))}
              />
              <output>{Math.round(threshold * 100)}%</output>
            </label>
            <div className="toolbar-group">
              <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                {uploadedName ? `${uploadedName} · ` : ""}
                {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loading || !text.trim()}
                onClick={runNow}
              >
                {loading ? "Scoring…" : "Classify"}
              </button>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className={`verdict-box ${verdictClass}`} aria-live="polite">
            <div className="verdict-top">
              <div>
                <div className="verdict-label">Classification Verdict</div>
                <p className="verdict-headline">{verdictHeading}</p>
                {verdictDesc && (
                  <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                    {verdictDesc}
                  </p>
                )}
              </div>
              <div className="verdict-prob">
                <div className="verdict-prob-num">
                  {probability === null ? "—" : `${(probability * 100).toFixed(1)}%`}
                </div>
                <div className="verdict-prob-sub">spam prob.</div>
              </div>
            </div>
            <ProbabilityBar probability={probability} threshold={threshold} />
          </div>

          <div className="subtabs">
            <button
              type="button"
              className={`subtab ${resultTab === "highlight" ? "active" : ""}`}
              onClick={() => setResultTab("highlight")}
            >
              Highlighted Text
            </button>
            <button
              type="button"
              className={`subtab ${resultTab === "weights" ? "active" : ""}`}
              onClick={() => setResultTab("weights")}
            >
              Term Contributions ({sortedTerms.length})
            </button>
          </div>

          <div className="panel-body">
            {resultTab === "highlight" ? (
              <>
                <div className="mark-legend">
                  <span>
                    <i className="legend-swatch spam" />
                    Positive weight (toward spam)
                  </span>
                  <span>
                    <i className="legend-swatch ham" />
                    Negative weight (toward legitimate)
                  </span>
                </div>
                {result ? (
                  <Marked text={text} weights={result.contributions} />
                ) : (
                  <p className="marked-box empty">Term highlights will appear after classification.</p>
                )}
              </>
            ) : sortedTerms.length === 0 ? (
              <p className="marked-box empty">No recognized terms with non-zero weights.</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Term</th>
                    <th>Direction</th>
                    <th className="weight-bar-cell">Magnitude</th>
                    <th className="right">Contribution</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedTerms.map((t) => {
                    const pos = t.weight > 0;
                    const pct = Math.max(4, (Math.abs(t.weight) / maxAbsWeight) * 100);
                    return (
                      <tr key={t.word}>
                        <td className="mono">{t.word}</td>
                        <td>
                          <span className={`badge ${pos ? "spam" : "ham"}`}>
                            {pos ? "Spam" : "Ham"}
                          </span>
                        </td>
                        <td className="weight-bar-cell">
                          <div className="weight-bar-track">
                            <div
                              className={`weight-bar-fill ${pos ? "spam" : "ham"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="right mono">
                          {pos ? "+" : ""}
                          {t.weight.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {metrics && (
        <div className="vocab-grid">
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Strongest Spam Indicators</h2>
              <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Click to append
              </span>
            </div>
            <div className="panel-body">
              <div className="term-list">
                {metrics.spam_words.map((w) => (
                  <button
                    key={w.word}
                    type="button"
                    className="term-btn spam"
                    onClick={() => insertWord(w.word)}
                  >
                    <span>{w.word}</span>
                    <span className="w">+{w.weight.toFixed(3)}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Strongest Legitimate Indicators</h2>
              <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                Click to append
              </span>
            </div>
            <div className="panel-body">
              <div className="term-list">
                {metrics.ham_words.map((w) => (
                  <button
                    key={w.word}
                    type="button"
                    className="term-btn ham"
                    onClick={() => insertWord(w.word)}
                  >
                    <span>{w.word}</span>
                    <span className="w">{w.weight.toFixed(3)}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
