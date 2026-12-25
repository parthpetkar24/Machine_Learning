import { useState } from "react";
import type { Diagnostics, LearningPoint, Metrics, ValidationPoint } from "../api";

type Props = {
  metrics: Metrics | null;
  diagnostics: Diagnostics | null;
};

const fmtPct = (v: number | undefined | null) =>
  v === undefined || v === null ? "—" : `${(v * 100).toFixed(2)}%`;
const fmtNum = (v: number | undefined | null, d = 4) =>
  v === undefined || v === null ? "—" : v.toFixed(d);
const fmtGap = (v: number | undefined | null) => {
  if (v === undefined || v === null) return "—";
  const pp = v * 100;
  return `${pp >= 0 ? "+" : ""}${pp.toFixed(2)} pp`;
};

function ValidationCurveChart({
  data,
  mode,
  selectedC,
}: {
  data: ValidationPoint[];
  mode: "f1" | "ll";
  selectedC: number;
}) {
  const W = 520;
  const H = 230;
  const P = { top: 18, right: 20, bottom: 38, left: 48 };
  const innerW = W - P.left - P.right;
  const innerH = H - P.top - P.bottom;

  const xs = data.map((d) => Math.log10(d.C));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const xPos = (c: number) => P.left + ((Math.log10(c) - minX) / (maxX - minX)) * innerW;

  const vals =
    mode === "f1"
      ? data.flatMap((d) => [d.train_f1, d.val_f1])
      : data.flatMap((d) => [d.train_ll, d.val_ll]);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const minY = mode === "f1" ? Math.max(0.75, Math.floor(rawMin * 20) / 20 - 0.02) : 0;
  const maxY = mode === "f1" ? 1.01 : Math.ceil(rawMax * 20) / 20 + 0.02;
  const yPos = (v: number) => P.top + ((maxY - v) / (maxY - minY)) * innerH;

  const trainPath = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${xPos(d.C).toFixed(1)},${yPos(mode === "f1" ? d.train_f1 : d.train_ll).toFixed(1)}`)
    .join(" ");
  const valPath = data
    .map((d, i) => `${i === 0 ? "M" : "L"}${xPos(d.C).toFixed(1)},${yPos(mode === "f1" ? d.val_f1 : d.val_ll).toFixed(1)}`)
    .join(" ");

  const yTicks = 5;
  const selX = xPos(selectedC);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Validation curve">
      {Array.from({ length: yTicks }, (_, i) => {
        const v = minY + ((maxY - minY) * i) / (yTicks - 1);
        const y = yPos(v);
        return (
          <g key={i}>
            <line x1={P.left} y1={y} x2={W - P.right} y2={y} stroke="#e5e7eb" strokeWidth="1" />
            <text x={P.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#6b7280" fontFamily="IBM Plex Mono, monospace">
              {v.toFixed(2)}
            </text>
          </g>
        );
      })}

      {/* Underfit & Overfit subtle background bands */}
      <rect x={P.left} y={P.top} width={Math.max(0, xPos(0.001) - P.left)} height={innerH} fill="#f3f4f6" opacity="0.7" />
      <rect x={xPos(0.03)} y={P.top} width={Math.max(0, W - P.right - xPos(0.03))} height={innerH} fill="#fdf2f2" opacity="0.55" />

      <text x={P.left + 6} y={P.top + 12} fontSize="9.5" fill="#6b7280" fontFamily="IBM Plex Sans, sans-serif">
        Underfit zone
      </text>
      <text x={W - P.right - 6} y={P.top + 12} textAnchor="end" fontSize="9.5" fill="#9b1c1c" fontFamily="IBM Plex Sans, sans-serif">
        Overfit zone
      </text>

      {/* Selected C line */}
      <line x1={selX} y1={P.top} x2={selX} y2={P.top + innerH} stroke="#111827" strokeWidth="1" strokeDasharray="3,3" />
      <text x={selX} y={P.top - 5} textAnchor="middle" fontSize="10" fill="#111827" fontFamily="IBM Plex Mono, monospace">
        C={selectedC}
      </text>

      <path d={trainPath} fill="none" stroke="#6b7280" strokeWidth="2" />
      <path d={valPath} fill="none" stroke="#1e4d7b" strokeWidth="2.2" />

      {data.map((d) => (
        <g key={d.C}>
          <circle
            cx={xPos(d.C)}
            cy={yPos(mode === "f1" ? d.val_f1 : d.val_ll)}
            r={d.C === selectedC ? 4 : 2.6}
            fill={d.C === selectedC ? "#1e4d7b" : "#ffffff"}
            stroke="#1e4d7b"
            strokeWidth="1.8"
          >
            <title>
              {`C=${d.C}: train=${(mode === "f1" ? d.train_f1 : d.train_ll).toFixed(4)}, val=${(mode === "f1" ? d.val_f1 : d.val_ll).toFixed(4)}`}
            </title>
          </circle>
          {[0.0001, 0.001, 0.01, 0.1, 1.0].includes(d.C) && (
            <text
              x={xPos(d.C)}
              y={H - P.bottom + 15}
              textAnchor="middle"
              fontSize="10"
              fill="#6b7280"
              fontFamily="IBM Plex Mono, monospace"
            >
              {d.C}
            </text>
          )}
        </g>
      ))}

      <line x1={P.left} y1={P.top + innerH} x2={W - P.right} y2={P.top + innerH} stroke="#9ca3af" strokeWidth="1" />
      <text x={P.left + innerW / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#4b5563" fontFamily="IBM Plex Sans, sans-serif">
        Regularization parameter C (log scale)
      </text>
    </svg>
  );
}

function LearningCurveChart({ data }: { data: LearningPoint[] }) {
  const W = 520;
  const H = 230;
  const P = { top: 18, right: 20, bottom: 38, left: 48 };
  const innerW = W - P.left - P.right;
  const innerH = H - P.top - P.bottom;

  const minX = Math.min(...data.map((d) => d.n));
  const maxX = Math.max(...data.map((d) => d.n));
  const xPos = (n: number) => P.left + ((n - minX) / (maxX - minX)) * innerW;

  const minY = 0.89;
  const maxY = 1.01;
  const yPos = (v: number) => P.top + ((maxY - v) / (maxY - minY)) * innerH;

  const trainPath = data.map((d, i) => `${i === 0 ? "M" : "L"}${xPos(d.n).toFixed(1)},${yPos(d.train_f1).toFixed(1)}`).join(" ");
  const valPath = data.map((d, i) => `${i === 0 ? "M" : "L"}${xPos(d.n).toFixed(1)},${yPos(d.val_f1).toFixed(1)}`).join(" ");

  const yTicks = [0.9, 0.925, 0.95, 0.975, 1.0];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Learning curve">
      {yTicks.map((v) => {
        const y = yPos(v);
        return (
          <g key={v}>
            <line x1={P.left} y1={y} x2={W - P.right} y2={y} stroke="#e5e7eb" strokeWidth="1" />
            <text x={P.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#6b7280" fontFamily="IBM Plex Mono, monospace">
              {v.toFixed(3)}
            </text>
          </g>
        );
      })}

      {/* Gap shading */}
      <path
        d={`${trainPath} ${[...data].reverse().map((d) => `L${xPos(d.n).toFixed(1)},${yPos(d.val_f1).toFixed(1)}`).join(" ")} Z`}
        fill="#1e4d7b"
        opacity="0.08"
      />

      <path d={trainPath} fill="none" stroke="#6b7280" strokeWidth="2" />
      <path d={valPath} fill="none" stroke="#1e4d7b" strokeWidth="2.2" />

      {data.map((d) => (
        <g key={d.n}>
          <circle cx={xPos(d.n)} cy={yPos(d.val_f1)} r="3" fill="#ffffff" stroke="#1e4d7b" strokeWidth="1.8">
            <title>{`n=${d.n}: train F1=${d.train_f1.toFixed(4)}, val F1=${d.val_f1.toFixed(4)} (gap=${((d.train_f1 - d.val_f1) * 100).toFixed(2)} pp)`}</title>
          </circle>
          <text x={xPos(d.n)} y={H - P.bottom + 15} textAnchor="middle" fontSize="10" fill="#6b7280" fontFamily="IBM Plex Mono, monospace">
            {d.n}
          </text>
        </g>
      ))}

      <line x1={P.left} y1={P.top + innerH} x2={W - P.right} y2={P.top + innerH} stroke="#9ca3af" strokeWidth="1" />
      <text x={P.left + innerW / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#4b5563" fontFamily="IBM Plex Sans, sans-serif">
        Training set size (rows per fold)
      </text>
    </svg>
  );
}

export default function DiagnosticsView({ metrics, diagnostics }: Props) {
  const [curveMode, setCurveMode] = useState<"f1" | "ll">("f1");

  if (!diagnostics || !diagnostics.available) {
    return (
      <div className="panel">
        <div className="panel-body empty-state">
          Diagnostics report not available. Run <span className="mono">python -m ml.evaluation.diagnostics</span> and restart the backend.
        </div>
      </div>
    );
  }

  const { splits, gaps, model, dataset, near_duplicates, error_analysis } = diagnostics;
  const verdictLabel =
    diagnostics.verdict === "well_fitted"
      ? "Well Fitted"
      : diagnostics.verdict === "mild_overfitting"
        ? "Mild Overfitting · No Underfitting"
        : diagnostics.verdict === "overfitting"
          ? "Overfitting Detected"
          : "Underfitting Detected";

  const bannerKind =
    diagnostics.verdict === "well_fitted"
      ? "good"
      : diagnostics.verdict === "mild_overfitting"
        ? ""
        : "bad";

  const badgeKind =
    diagnostics.verdict === "well_fitted"
      ? "ham"
      : diagnostics.verdict === "mild_overfitting"
        ? "warn"
        : "spam";

  const cm = metrics?.confusion ?? {
    tn: splits?.test.tn ?? 0,
    fp: splits?.test.fp ?? 0,
    fn: splits?.test.fn ?? 0,
    tp: splits?.test.tp ?? 0,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Model Diagnostics</h1>
          <p className="page-subtitle">
            Bias-variance audit comparing training, 5-fold stratified cross-validation, and holdout test performance.
          </p>
        </div>
        {model && (
          <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
            C = {model.C} · {model.vocab_size.toLocaleString()} features · L2 norm {model.coef_l2_norm.toFixed(2)}
          </span>
        )}
      </div>

      <div className={`verdict-banner ${bannerKind}`}>
        <div>
          <span className={`badge ${badgeKind}`}>{verdictLabel}</span>
          <p>{diagnostics.summary}</p>
        </div>
      </div>

      {splits && (
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Train vs Cross-Validation vs Test Comparison</h2>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              n_train = {dataset?.train_rows.toLocaleString()} · n_test = {dataset?.test_rows.toLocaleString()}
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metric</th>
                  <th className="right">Training Set</th>
                  <th className="right">5-Fold CV (Val)</th>
                  <th className="right">Holdout Test</th>
                  <th className="right">Train − CV Gap</th>
                  <th className="right">Train − Test Gap</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Accuracy</td>
                  <td className="right mono">{fmtPct(splits.train.accuracy)}</td>
                  <td className="right mono">
                    {fmtPct(splits.cv.accuracy)}{" "}
                    <span style={{ color: "var(--text-muted)" }}>±{fmtPct(splits.cv.accuracy_std)}</span>
                  </td>
                  <td className="right mono">{fmtPct(splits.test.accuracy)}</td>
                  <td className="right mono">{fmtGap(gaps?.train_minus_cv_accuracy)}</td>
                  <td className="right mono">{fmtGap(gaps?.train_minus_test_accuracy)}</td>
                </tr>
                <tr className="highlight-row">
                  <td>F1 Score</td>
                  <td className="right mono">{fmtNum(splits.train.f1)}</td>
                  <td className="right mono">
                    {fmtNum(splits.cv.f1)}{" "}
                    <span style={{ color: "var(--text-muted)" }}>±{fmtNum(splits.cv.f1_std)}</span>
                  </td>
                  <td className="right mono">{fmtNum(splits.test.f1)}</td>
                  <td className="right mono">{fmtGap(gaps?.train_minus_cv_f1)}</td>
                  <td className="right mono">{fmtGap(gaps?.train_minus_test_f1)}</td>
                </tr>
                <tr>
                  <td>Precision</td>
                  <td className="right mono">{fmtNum(splits.train.precision)}</td>
                  <td className="right mono">{fmtNum(splits.cv.precision)}</td>
                  <td className="right mono">{fmtNum(splits.test.precision)}</td>
                  <td className="right mono">{fmtGap(splits.train.precision - splits.cv.precision)}</td>
                  <td className="right mono">{fmtGap(splits.train.precision - splits.test.precision)}</td>
                </tr>
                <tr>
                  <td>Recall</td>
                  <td className="right mono">{fmtNum(splits.train.recall)}</td>
                  <td className="right mono">{fmtNum(splits.cv.recall)}</td>
                  <td className="right mono">{fmtNum(splits.test.recall)}</td>
                  <td className="right mono">{fmtGap(splits.train.recall - splits.cv.recall)}</td>
                  <td className="right mono">{fmtGap(splits.train.recall - splits.test.recall)}</td>
                </tr>
                <tr>
                  <td>ROC AUC</td>
                  <td className="right mono">{fmtNum(splits.train.roc_auc)}</td>
                  <td className="right mono">{fmtNum(splits.cv.roc_auc)}</td>
                  <td className="right mono">{fmtNum(splits.test.roc_auc)}</td>
                  <td className="right mono">{fmtGap(splits.train.roc_auc - splits.cv.roc_auc)}</td>
                  <td className="right mono">{fmtGap(splits.train.roc_auc - splits.test.roc_auc)}</td>
                </tr>
                <tr>
                  <td>Log Loss (lower is better)</td>
                  <td className="right mono">{fmtNum(splits.train.log_loss)}</td>
                  <td className="right mono">{fmtNum(splits.cv.log_loss)}</td>
                  <td className="right mono">{fmtNum(splits.test.log_loss)}</td>
                  <td className="right mono">
                    +{fmtNum(gaps?.cv_minus_train_log_loss)} (val − train)
                  </td>
                  <td className="right mono">
                    +{fmtNum(splits.test.log_loss - splits.train.log_loss)} (test − train)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="charts-grid">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Validation Curve (Regularization C)</h2>
            <div className="toolbar-group">
              <button
                type="button"
                className={`btn btn-sm ${curveMode === "f1" ? "btn-primary" : ""}`}
                onClick={() => setCurveMode("f1")}
              >
                F1 Score
              </button>
              <button
                type="button"
                className={`btn btn-sm ${curveMode === "ll" ? "btn-primary" : ""}`}
                onClick={() => setCurveMode("ll")}
              >
                Log Loss
              </button>
            </div>
          </div>
          <div className="panel-body">
            {diagnostics.validation_curve && model && (
              <ValidationCurveChart
                data={diagnostics.validation_curve}
                mode={curveMode}
                selectedC={model.C}
              />
            )}
            <div className="chart-legend">
              <span className="chart-legend-item">
                <i className="chart-line-swatch" style={{ background: "#6b7280" }} />
                Training
              </span>
              <span className="chart-legend-item">
                <i className="chart-line-swatch" style={{ background: "#1e4d7b" }} />
                5-Fold CV Validation
              </span>
              <span className="chart-legend-item">
                <i className="chart-line-swatch dashed" style={{ color: "#111827" }} />
                Selected C={model?.C}
              </span>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Learning Curve (F1 Score)</h2>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              5-fold stratified CV
            </span>
          </div>
          <div className="panel-body">
            {diagnostics.learning_curve && <LearningCurveChart data={diagnostics.learning_curve} />}
            <div className="chart-legend">
              <span className="chart-legend-item">
                <i className="chart-line-swatch" style={{ background: "#6b7280" }} />
                Training F1
              </span>
              <span className="chart-legend-item">
                <i className="chart-line-swatch" style={{ background: "#1e4d7b" }} />
                Validation F1 (converges ~0.972)
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="charts-grid">
        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Confusion Matrix (Holdout Test Set)</h2>
            <span className="mono" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
              n = {cm.tn + cm.fp + cm.fn + cm.tp}
            </span>
          </div>
          <div className="panel-body">
            <div className="matrix-grid">
              <div className="matrix-head" />
              <div className="matrix-head">Pred: Legitimate</div>
              <div className="matrix-head">Pred: Spam</div>

              <div className="matrix-head row">Actual: Legit</div>
              <div className="matrix-cell good">
                <div className="matrix-count">{cm.tn}</div>
                <div className="matrix-tag">True Negative</div>
              </div>
              <div className="matrix-cell err">
                <div className="matrix-count">{cm.fp}</div>
                <div className="matrix-tag">False Positive</div>
              </div>

              <div className="matrix-head row">Actual: Spam</div>
              <div className="matrix-cell err">
                <div className="matrix-count">{cm.fn}</div>
                <div className="matrix-tag">False Negative</div>
              </div>
              <div className="matrix-cell good">
                <div className="matrix-count">{cm.tp}</div>
                <div className="matrix-tag">True Positive</div>
              </div>
            </div>

            {error_analysis && (
              <p style={{ margin: "12px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                All <strong>{error_analysis.total_errors}</strong> test errors fall in a moderate probability band
                (<span className="mono">{error_analysis.min_error_prob}</span> to{" "}
                <span className="mono">{error_analysis.max_error_prob}</span>), with zero high-confidence misclassifications.
              </p>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Data Integrity & Leakage Checks</h2>
          </div>
          <table className="data-table">
            <tbody>
              <tr>
                <td>Raw dataset rows</td>
                <td className="right mono">{dataset?.raw_rows.toLocaleString()}</td>
              </tr>
              <tr>
                <td>Exact duplicates dropped</td>
                <td className="right mono">{dataset?.exact_duplicates_dropped.toLocaleString()}</td>
              </tr>
              <tr>
                <td>Exact train/test overlap</td>
                <td className="right mono">{dataset?.exact_train_test_overlap}</td>
              </tr>
              <tr>
                <td>Conflicting-label groups / null values</td>
                <td className="right mono">
                  {dataset?.conflicting_labels} / {dataset?.null_values}
                </td>
              </tr>
              <tr>
                <td>Class balance (spam rate: train / test)</td>
                <td className="right mono">
                  {fmtPct(dataset?.train_spam_rate)} / {fmtPct(dataset?.test_spam_rate)}
                </td>
              </tr>
              <tr>
                <td>Near-duplicates (cosine ≥ 0.90) in test</td>
                <td className="right mono">
                  {near_duplicates?.ge_0_90} / {dataset?.test_rows} (
                  {dataset ? ((near_duplicates!.ge_0_90 / dataset.test_rows) * 100).toFixed(1) : 0}%)
                </td>
              </tr>
              <tr>
                <td>Test accuracy on cosine ≥ 0.90 vs &lt; 0.90</td>
                <td className="right mono">
                  {fmtPct(near_duplicates?.acc_ge_0_90)} vs {fmtPct(near_duplicates?.acc_lt_0_90)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header">
          <h2 className="panel-title">Engineering Observations</h2>
        </div>
        <div className="panel-body">
          <ul className="notes-list">
            <li>
              <strong>No underfitting:</strong> Training accuracy is 99.73% and 5-fold CV F1 peaks at 0.9720 with <span className="mono">C=0.01</span>. Underfitting only occurs below <span className="mono">C=0.001</span>.
            </li>
            <li>
              <strong>Mild variance / overfitting:</strong> The train-to-CV gap is +1.57 pp accuracy and +2.46 pp F1, with CV log loss roughly double training log loss (0.0825 vs 0.0419). Dropping <span className="mono">C</span> to <span className="mono">0.003</span> lowers the F1 gap to +2.02 pp with nearly identical CV F1 (0.9714 ± 0.0023).
            </li>
            <li>
              <strong>Near-duplicate effect:</strong> Although exact duplicates are removed, 22.5% of test rows have TF-IDF cosine similarity ≥ 0.90 to a training email (100% accuracy on that subset vs 97.49% on the remaining 718 emails).
            </li>
            <li>
              <strong>Domain shift limitation:</strong> Legitimate emails originate from Enron corporate mail, so terms like <span className="mono">enron</span>, <span className="mono">hpl</span>, <span className="mono">daren</span>, and <span className="mono">meter</span> carry strong negative weights. Modern phishing or personal mail may need retraining on a contemporary corpus.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
