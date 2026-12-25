import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent } from "react";
import {
  classifyEml,
  connectEmail,
  disconnectEmail,
  getEmailProviders,
  scanEmailFolder,
} from "../api";
import type { ClassifiedMessage, EmailProvider, EmailSession, ScanResult } from "../api";
import Marked from "./Marked";
import ProbabilityBar from "./ProbabilityBar";

type Props = {
  threshold: number;
  onThresholdChange: (value: number) => void;
  session: EmailSession | null;
  onSessionChange: (session: EmailSession | null) => void;
  scanResult: ScanResult | null;
  onScanResultChange: (result: ScanResult | null) => void;
};

type FilterMode = "all" | "spam" | "ham" | "unknown";

const PROVIDER_STEPS: Record<string, string[]> = {
  gmail: [
    "Enable 2-Step Verification on your Google Account.",
    "Go to Google Account > Security > App passwords.",
    "Create a password for Mail and paste the 16-character code here.",
    "Ensure IMAP access is enabled in Gmail Settings > Forwarding and POP/IMAP.",
  ],
  outlook: [
    "Sign in to your Microsoft Account security settings.",
    "If two-step verification is active, generate an App Password.",
    "Use outlook.office365.com on port 993 with SSL/TLS enabled.",
  ],
  yahoo: [
    "Open Yahoo Account Info > Account Security.",
    "Generate a one-time App Password for Mail.",
    "Enter your Yahoo email address and the generated App Password.",
  ],
  icloud: [
    "Sign in to account.apple.com > Sign-In and Security.",
    "Select App-Specific Passwords and create a new label.",
    "Use your full @icloud.com email address and the generated password.",
  ],
  fastmail: [
    "Open Fastmail Settings > Privacy & Security > Integrations.",
    "Create a new App Password with IMAP access.",
    "Connect using imap.fastmail.com on port 993.",
  ],
  custom: [
    "Enter your mail server hostname and IMAP port (usually 993 for SSL/TLS or 143 for STARTTLS).",
    "Use your full mailbox login name and password or app password.",
    "Connections are read-only and never mark messages as read.",
  ],
};

function labelFor(msg: ClassifiedMessage, threshold: number): "spam" | "ham" | "unknown" {
  if (msg.known_words === 0 || msg.spam_probability === null) return "unknown";
  return msg.spam_probability >= threshold ? "spam" : "ham";
}

function shortDate(dateStr: string): string {
  if (!dateStr) return "";
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return dateStr.slice(0, 22);
  return new Date(parsed).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function InboxView({
  threshold,
  onThresholdChange,
  session,
  onSessionChange,
  scanResult,
  onScanResultChange,
}: Props) {
  const [providers, setProviders] = useState<EmailProvider[]>([]);
  const [providerId, setProviderId] = useState("gmail");
  const [host, setHost] = useState("imap.gmail.com");
  const [port, setPort] = useState(993);
  const [useSsl, setUseSsl] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [folder, setFolder] = useState("INBOX");
  const [limit, setLimit] = useState(20);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [search, setSearch] = useState("");
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"highlight" | "plain" | "weights">("highlight");

  const [connecting, setConnecting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [emlPreview, setEmlPreview] = useState<ClassifiedMessage | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getEmailProviders()
      .then((res) => setProviders(res.providers))
      .catch(() => {
        // Fallback when backend is temporarily offline
      });
  }, []);

  const selectProvider = (p: EmailProvider) => {
    setProviderId(p.id);
    if (p.host) setHost(p.host);
    setPort(p.port);
    setUseSsl(p.use_ssl);
    setError("");
  };

  const handleConnect = async (e: FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setError("");
    try {
      const s = await connectEmail({ host, port, use_ssl: useSsl, username, password });
      onSessionChange(s);
      setPassword("");
      const initialFolder = s.folders.includes("INBOX") ? "INBOX" : s.folders[0] ?? "INBOX";
      setFolder(initialFolder);
      setScanning(true);
      try {
        const res = await scanEmailFolder(s.session_id, {
          folder: initialFolder,
          limit,
          threshold,
        });
        onScanResultChange(res);
        setSelectedUid(res.messages[0]?.uid ?? null);
      } catch (scanErr) {
        setError((scanErr as Error).message);
      } finally {
        setScanning(false);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const handleScan = async (targetFolder = folder, targetLimit = limit) => {
    if (!session) return;
    setScanning(true);
    setError("");
    try {
      const res = await scanEmailFolder(session.session_id, {
        folder: targetFolder,
        limit: targetLimit,
        threshold,
      });
      onScanResultChange(res);
      setSelectedUid((prev) =>
        res.messages.some((m) => m.uid === prev) ? prev : res.messages[0]?.uid ?? null
      );
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (msg.toLowerCase().includes("expired")) {
        onSessionChange(null);
        onScanResultChange(null);
      }
    } finally {
      setScanning(false);
    }
  };

  const handleDisconnect = async () => {
    if (session) {
      await disconnectEmail(session.session_id).catch(() => {});
    }
    onSessionChange(null);
    onScanResultChange(null);
    setSelectedUid(null);
    setFilter("all");
    setSearch("");
    setError("");
  };

  const processEmlFile = async (file: File) => {
    setError("");
    try {
      const raw = await file.text();
      const result = await classifyEml(raw, threshold);
      setEmlPreview(result);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processEmlFile(file);
    e.target.value = "";
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processEmlFile(file);
  };

  const liveCounts = useMemo(() => {
    const msgs = scanResult?.messages ?? [];
    let spam = 0;
    let ham = 0;
    let unknown = 0;
    for (const m of msgs) {
      const v = labelFor(m, threshold);
      if (v === "spam") spam += 1;
      else if (v === "ham") ham += 1;
      else unknown += 1;
    }
    return { total: msgs.length, spam, ham, unknown };
  }, [scanResult, threshold]);

  const filteredMessages = useMemo(() => {
    const msgs = scanResult?.messages ?? [];
    const q = search.trim().toLowerCase();
    return msgs.filter((m) => {
      const v = labelFor(m, threshold);
      if (filter !== "all" && v !== filter) return false;
      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        m.preview.toLowerCase().includes(q)
      );
    });
  }, [scanResult, threshold, filter, search]);

  const activeMessage = useMemo(
    () =>
      filteredMessages.find((m) => m.uid === selectedUid) ??
      scanResult?.messages.find((m) => m.uid === selectedUid) ??
      null,
    [filteredMessages, scanResult, selectedUid]
  );

  const selectedProvider = providers.find((p) => p.id === providerId);

  if (!session) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Connect Email Account</h1>
            <p className="page-subtitle">
              Connect any IMAP mailbox in read-only mode to fetch recent messages and classify spam automatically.
            </p>
          </div>
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="connect-grid">
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">IMAP Connection</h2>
              <span className="badge accent">Read-Only</span>
            </div>
            <form className="panel-body form-stack" onSubmit={handleConnect}>
              <div className="field">
                <label>Email provider</label>
                <div className="provider-pills">
                  {(providers.length > 0
                    ? providers
                    : [
                        { id: "gmail", name: "Gmail", host: "imap.gmail.com", port: 993, use_ssl: true, note: "" },
                        { id: "outlook", name: "Outlook", host: "outlook.office365.com", port: 993, use_ssl: true, note: "" },
                        { id: "yahoo", name: "Yahoo", host: "imap.mail.yahoo.com", port: 993, use_ssl: true, note: "" },
                        { id: "icloud", name: "iCloud", host: "imap.mail.me.com", port: 993, use_ssl: true, note: "" },
                        { id: "fastmail", name: "Fastmail", host: "imap.fastmail.com", port: 993, use_ssl: true, note: "" },
                        { id: "custom", name: "Custom IMAP", host: "", port: 993, use_ssl: true, note: "" },
                      ]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`provider-btn ${providerId === p.id ? "active" : ""}`}
                      onClick={() => selectProvider(p)}
                    >
                      {p.id === "outlook" ? "Outlook / 365" : p.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label htmlFor="imap-email">Email address</label>
                <input
                  id="imap-email"
                  type="email"
                  className="input"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="imap-password">Password / App Password</label>
                <div className="password-wrap">
                  <input
                    id="imap-password"
                    type={showPassword ? "text" : "password"}
                    className="input mono"
                    required
                    autoComplete="current-password"
                    placeholder="Enter app password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="imap-host">IMAP server</label>
                  <input
                    id="imap-host"
                    type="text"
                    className="input mono"
                    required
                    placeholder="imap.example.com"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="imap-port">Port</label>
                  <input
                    id="imap-port"
                    type="number"
                    className="input mono"
                    min={1}
                    max={65535}
                    required
                    value={port}
                    onChange={(e) => setPort(Number(e.target.value))}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={useSsl}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setUseSsl(next);
                      if (next && port === 143) setPort(993);
                      if (!next && port === 993) setPort(143);
                    }}
                  />
                  Use SSL/TLS encryption
                </label>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={connecting}
                >
                  {connecting ? "Connecting & Scanning…" : "Connect & Scan Inbox"}
                </button>
              </div>
            </form>
            <div className="panel-footer">
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Security: Credentials are stored strictly in backend memory for the active session (30-minute idle timeout), never written to disk or logged, and cleared immediately when you disconnect.
              </span>
            </div>
          </section>

          <div className="form-stack" style={{ gap: 16 }}>
            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Setup Instructions</h2>
              </div>
              <div className="panel-body">
                <p style={{ margin: 0, fontSize: 13, color: "var(--text)" }}>
                  <strong>{selectedProvider?.name ?? providerId.toUpperCase()}</strong>
                  {selectedProvider?.note ? ` — ${selectedProvider.note}` : ""}
                </p>
                <ol className="help-list">
                  {(PROVIDER_STEPS[providerId] ?? PROVIDER_STEPS.custom).map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
                <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                  Messages are fetched with <span className="mono">BODY.PEEK[]</span> in read-only mode, so unread status and mailbox contents are never modified.
                </p>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2 className="panel-title">Quick Offline Check (.eml)</h2>
              </div>
              <div className="panel-body">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".eml,.txt,message/rfc822"
                  style={{ display: "none" }}
                  onChange={onFileInput}
                />
                <div
                  className={`dropzone ${dragging ? "dragging" : ""}`}
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                >
                  <p>Drop an <span className="mono">.eml</span> file here or click to browse</p>
                  <p className="sub">Parses headers and body locally via the API without connecting an email account.</p>
                </div>

                {emlPreview && (
                  <div style={{ marginTop: 12, border: "1px solid var(--border)", borderRadius: "var(--radius)" }}>
                    <div
                      className={`verdict-box ${labelFor(emlPreview, threshold) === "spam" ? "spam" : labelFor(emlPreview, threshold) === "ham" ? "ham" : "neutral"}`}
                      style={{ padding: 12, borderBottom: 0 }}
                    >
                      <div className="verdict-top">
                        <div style={{ minWidth: 0 }}>
                          <span className={`badge ${labelFor(emlPreview, threshold)}`}>
                            {labelFor(emlPreview, threshold) === "spam"
                              ? "Spam"
                              : labelFor(emlPreview, threshold) === "ham"
                                ? "Legitimate"
                                : "Unknown"}
                          </span>
                          <p style={{ margin: "5px 0 0", fontWeight: 600, fontSize: 13.5 }}>
                            {emlPreview.subject}
                          </p>
                          <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                            From: {emlPreview.sender}
                          </p>
                        </div>
                        <div className="verdict-prob">
                          <div className="verdict-prob-num" style={{ fontSize: 18 }}>
                            {emlPreview.spam_probability === null
                              ? "—"
                              : `${(emlPreview.spam_probability * 100).toFixed(1)}%`}
                          </div>
                        </div>
                      </div>
                      <ProbabilityBar probability={emlPreview.spam_probability} threshold={threshold} />
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  const activeVerdict = activeMessage ? labelFor(activeMessage, threshold) : null;
  const activeTerms = activeMessage
    ? Object.entries(activeMessage.contributions)
        .map(([word, weight]) => ({ word, weight }))
        .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))
        .slice(0, 16)
    : [];
  const activeMaxW = Math.max(0.01, ...activeTerms.map((t) => Math.abs(t.weight)));

  return (
    <div>
      <div className="inbox-toolbar">
        <div className="account-tag">
          <span className="status-dot online" />
          <strong>{session.email}</strong>
          <span className="account-host">
            {session.host}:{session.port}
          </span>
        </div>

        <div className="toolbar-group">
          <select
            className="select select-sm"
            aria-label="Folder"
            value={folder}
            onChange={(e) => {
              const next = e.target.value;
              setFolder(next);
              void handleScan(next, limit);
            }}
          >
            {session.folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            className="select select-sm"
            aria-label="Message limit"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            {[10, 20, 30, 50].map((n) => (
              <option key={n} value={n}>
                Latest {n}
              </option>
            ))}
          </select>

          <label className="threshold-control" style={{ marginLeft: 4 }}>
            <span>Threshold</span>
            <input
              type="range"
              min={0.05}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(e) => onThresholdChange(Number(e.target.value))}
              style={{ width: 90 }}
            />
            <output>{Math.round(threshold * 100)}%</output>
          </label>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={scanning}
            onClick={() => void handleScan(folder, limit)}
          >
            {scanning ? "Scanning…" : "Scan Folder"}
          </button>

          <button type="button" className="btn btn-danger btn-sm" onClick={handleDisconnect}>
            Disconnect
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="stat-strip">
        <div className="stat-cell">
          <div className="stat-label">Scanned</div>
          <div className="stat-value">{liveCounts.total}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Spam Flagged</div>
          <div className="stat-value spam">{liveCounts.spam}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Legitimate</div>
          <div className="stat-value ham">{liveCounts.ham}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Unrecognized</div>
          <div className="stat-value">{liveCounts.unknown}</div>
        </div>
        <div className="stat-cell">
          <div className="stat-label">Folder Total</div>
          <div className="stat-value">{scanResult?.total_in_folder.toLocaleString() ?? "—"}</div>
        </div>
      </div>

      <div className="mailbox-split">
        <div className="msg-list-pane">
          <div className="msg-filter-bar">
            <div className="filter-tabs">
              {(
                [
                  ["all", `All (${liveCounts.total})`],
                  ["spam", `Spam (${liveCounts.spam})`],
                  ["ham", `Ham (${liveCounts.ham})`],
                  ["unknown", `Unk (${liveCounts.unknown})`],
                ] as [FilterMode, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-tab ${filter === key ? "active" : ""}`}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="input"
              style={{ height: 30, fontSize: 12.5 }}
              placeholder="Filter by sender or subject…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="msg-scroll">
            {scanning && liveCounts.total === 0 ? (
              <div className="empty-state">Fetching messages from {folder}…</div>
            ) : filteredMessages.length === 0 ? (
              <div className="empty-state">No messages match the current filter.</div>
            ) : (
              filteredMessages.map((m) => {
                const v = labelFor(m, threshold);
                return (
                  <button
                    key={m.uid}
                    type="button"
                    className={`msg-item ${v} ${activeMessage?.uid === m.uid ? "selected" : ""}`}
                    onClick={() => setSelectedUid(m.uid)}
                  >
                    <div className="msg-item-top">
                      <span className="msg-sender">{m.sender}</span>
                      <span className={`msg-prob ${v}`}>
                        {m.spam_probability === null
                          ? "N/A"
                          : `${(m.spam_probability * 100).toFixed(0)}%`}
                      </span>
                    </div>
                    <div className="msg-subject">{m.subject}</div>
                    <div className="msg-preview">{m.preview || "(Empty body)"}</div>
                    <div className="msg-date">
                      <span>{shortDate(m.date)}</span>
                      <span className={`badge ${v}`} style={{ padding: "0 5px", fontSize: 10 }}>
                        {v === "spam" ? "Spam" : v === "ham" ? "Legit" : "Unk"}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="msg-detail-pane">
          {!activeMessage ? (
            <div className="empty-state">Select a message from the list to inspect its classification and term breakdown.</div>
          ) : (
            <>
              <div
                className={`verdict-box ${activeVerdict === "spam" ? "spam" : activeVerdict === "ham" ? "ham" : "neutral"}`}
              >
                <div className="verdict-top">
                  <div>
                    <div className="verdict-label">Classification</div>
                    <p className="verdict-headline">
                      {activeVerdict === "spam"
                        ? "Flagged as Spam"
                        : activeVerdict === "ham"
                          ? "Legitimate (Not Spam)"
                          : "Insufficient Vocabulary Match"}
                    </p>
                    <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Matched {activeMessage.known_words} of {activeMessage.total_words} tokens against model vocabulary.
                    </p>
                  </div>
                  <div className="verdict-prob">
                    <div className="verdict-prob-num">
                      {activeMessage.spam_probability === null
                        ? "—"
                        : `${(activeMessage.spam_probability * 100).toFixed(1)}%`}
                    </div>
                    <div className="verdict-prob-sub">spam prob.</div>
                  </div>
                </div>
                <ProbabilityBar probability={activeMessage.spam_probability} threshold={threshold} />
              </div>

              <div className="msg-detail-headers">
                <h2 className="msg-detail-subject">{activeMessage.subject}</h2>
                <dl className="header-kv">
                  <dt>From</dt>
                  <dd className="mono">{activeMessage.sender}</dd>
                  {activeMessage.recipient && (
                    <>
                      <dt>To</dt>
                      <dd className="mono">{activeMessage.recipient}</dd>
                    </>
                  )}
                  {activeMessage.date && (
                    <>
                      <dt>Date</dt>
                      <dd>{activeMessage.date}</dd>
                    </>
                  )}
                  {activeMessage.attachments.length > 0 && (
                    <>
                      <dt>Files</dt>
                      <dd className="mono">{activeMessage.attachments.join(", ")}</dd>
                    </>
                  )}
                </dl>
              </div>

              <div className="subtabs">
                <button
                  type="button"
                  className={`subtab ${detailTab === "highlight" ? "active" : ""}`}
                  onClick={() => setDetailTab("highlight")}
                >
                  Highlighted Body
                </button>
                <button
                  type="button"
                  className={`subtab ${detailTab === "plain" ? "active" : ""}`}
                  onClick={() => setDetailTab("plain")}
                >
                  Plain Text
                </button>
                <button
                  type="button"
                  className={`subtab ${detailTab === "weights" ? "active" : ""}`}
                  onClick={() => setDetailTab("weights")}
                >
                  Term Contributions ({activeTerms.length})
                </button>
              </div>

              <div className="panel-body">
                {detailTab === "highlight" && (
                  <>
                    <div className="mark-legend">
                      <span>
                        <i className="legend-swatch spam" />
                        Spam signal
                      </span>
                      <span>
                        <i className="legend-swatch ham" />
                        Legitimate signal
                      </span>
                    </div>
                    <Marked
                      text={activeMessage.body || activeMessage.subject}
                      weights={activeMessage.contributions}
                    />
                  </>
                )}
                {detailTab === "plain" && (
                  <pre
                    style={{
                      margin: 0,
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                      fontFamily: "var(--mono)",
                      fontSize: 12.5,
                      lineHeight: 1.55,
                    }}
                  >
                    {activeMessage.body || "(No plain text body)"}
                  </pre>
                )}
                {detailTab === "weights" && (
                  activeTerms.length === 0 ? (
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
                        {activeTerms.map((t) => {
                          const pos = t.weight > 0;
                          const pct = Math.max(4, (Math.abs(t.weight) / activeMaxW) * 100);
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
                  )
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
