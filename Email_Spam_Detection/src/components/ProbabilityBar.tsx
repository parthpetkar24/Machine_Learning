type Props = {
  probability: number | null;
  threshold: number;
};

export default function ProbabilityBar({ probability, threshold }: Props) {
  const isSpam = probability !== null && probability >= threshold;
  const widthPct = probability === null ? 0 : Math.max(0, Math.min(100, probability * 100));
  const thrPct = Math.max(0, Math.min(100, threshold * 100));

  return (
    <div className="prob-bar-wrap">
      <div className="prob-bar" role="img" aria-label={`Spam probability ${widthPct.toFixed(1)}%`}>
        <div
          className={`prob-bar-fill ${isSpam ? "spam" : "ham"}`}
          style={{ width: `${widthPct}%` }}
        />
        <span
          className="prob-threshold-tick"
          style={{ left: `calc(${thrPct}% - 1px)` }}
          title={`Decision threshold: ${Math.round(thrPct)}%`}
        />
      </div>
      <div className="prob-bar-meta">
        <span>0%</span>
        <span>Threshold {Math.round(thrPct)}%</span>
        <span>100%</span>
      </div>
    </div>
  );
}
