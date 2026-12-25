import { useEffect, useState } from "react";
import { getDiagnostics, getHealth, getMetrics } from "./api";
import type { Diagnostics, EmailSession, Metrics, ScanResult } from "./api";
import ClassifyView from "./components/ClassifyView";
import DiagnosticsView from "./components/DiagnosticsView";
import InboxView from "./components/InboxView";

type Tab = "classify" | "inbox" | "diagnostics";

export default function App() {
  const [tab, setTab] = useState<Tab>("classify");
  const [threshold, setThreshold] = useState(0.5);
  const [online, setOnline] = useState<boolean | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);

  const [session, setSession] = useState<EmailSession | null>(null);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  useEffect(() => {
    getHealth()
      .then(() => setOnline(true))
      .catch(() => setOnline(false));
    getMetrics()
      .then((m) => {
        setMetrics(m);
        setOnline(true);
      })
      .catch(() => setOnline(false));
    getDiagnostics()
      .then(setDiagnostics)
      .catch(() => {});
  }, []);

  const liveSpamCount =
    scanResult?.messages.filter(
      (m) => m.known_words > 0 && m.spam_probability !== null && m.spam_probability >= threshold
    ).length ?? 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <svg
              className="brand-mark"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
            <span>MailFilter</span>
          </div>

          <nav className="nav" aria-label="Primary">
            <button
              type="button"
              className={`nav-btn ${tab === "classify" ? "active" : ""}`}
              onClick={() => setTab("classify")}
            >
              Classify
            </button>
            <button
              type="button"
              className={`nav-btn ${tab === "inbox" ? "active" : ""}`}
              onClick={() => setTab("inbox")}
            >
              Inbox Scan
              {session && scanResult && (
                <span className={`nav-count ${liveSpamCount > 0 ? "spam" : ""}`}>
                  {liveSpamCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`nav-btn ${tab === "diagnostics" ? "active" : ""}`}
              onClick={() => setTab("diagnostics")}
            >
              Diagnostics
            </button>
          </nav>

          <div className="topbar-right">
            {session && (
              <span className="mono" style={{ color: "var(--text-secondary)" }}>
                {session.email}
              </span>
            )}
            <span className="status-inline">
              <span
                className={`status-dot ${online === true ? "online" : online === false ? "offline" : ""}`}
              />
              {online === true ? "API Online" : online === false ? "API Offline" : "Checking…"}
            </span>
          </div>
        </div>
      </header>

      <main className="container">
        {tab === "classify" && (
          <ClassifyView
            metrics={metrics}
            threshold={threshold}
            onThresholdChange={setThreshold}
          />
        )}
        {tab === "inbox" && (
          <InboxView
            threshold={threshold}
            onThresholdChange={setThreshold}
            session={session}
            onSessionChange={setSession}
            scanResult={scanResult}
            onScanResultChange={setScanResult}
          />
        )}
        {tab === "diagnostics" && (
          <DiagnosticsView metrics={metrics} diagnostics={diagnostics} />
        )}
      </main>

      <footer className="footer-bar">
        <div className="footer-inner">
          <span>
            TF-IDF + Logistic Regression ({metrics?.vocab_size.toLocaleString() ?? "3,000"} word vocabulary)
          </span>
          <span className="mono">
            Test accuracy: {metrics ? `${(metrics.accuracy * 100).toFixed(1)}%` : "—"} · F1:{" "}
            {metrics ? metrics.f1.toFixed(3) : "—"}
          </span>
        </div>
      </footer>
    </div>
  );
}
