export type Word = { word: string; weight: number };

export type Prediction = {
  label: "spam" | "ham";
  spam_probability: number | null;
  threshold?: number;
  total_words: number;
  known_words: number;
  contributions: Record<string, number>;
};

export type Metrics = {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  roc_auc?: number;
  confusion: { tn: number; fp: number; fn: number; tp: number };
  test_size: number;
  vocab_size: number;
  C?: number;
  spam_words: Word[];
  ham_words: Word[];
};

export type SplitMetrics = {
  accuracy: number;
  accuracy_std?: number;
  precision: number;
  precision_std?: number;
  recall: number;
  recall_std?: number;
  f1: number;
  f1_std?: number;
  roc_auc: number;
  roc_auc_std?: number;
  log_loss: number;
  log_loss_std?: number;
  brier?: number;
  tn?: number;
  fp?: number;
  fn?: number;
  tp?: number;
};

export type ValidationPoint = {
  C: number;
  train_f1: number;
  val_f1: number;
  val_std: number;
  train_ll: number;
  val_ll: number;
};

export type LearningPoint = {
  n: number;
  train_f1: number;
  val_f1: number;
  val_std: number;
};

export type Diagnostics = {
  available: boolean;
  verdict?: "well_fitted" | "mild_overfitting" | "overfitting" | "underfitting";
  summary?: string;
  model?: {
    algorithm: string;
    C: number;
    class_weight: string | null;
    solver: string;
    n_iter: number;
    vocab_size: number;
    intercept: number;
    coef_l2_norm: number;
    near_zero_coef: number;
  };
  dataset?: {
    raw_rows: number;
    exact_duplicates_dropped: number;
    conflicting_labels: number;
    null_values: number;
    train_rows: number;
    test_rows: number;
    train_spam_rate: number;
    test_spam_rate: number;
    exact_train_test_overlap: number;
  };
  splits?: {
    train: SplitMetrics;
    cv: SplitMetrics;
    test: SplitMetrics;
  };
  gaps?: {
    train_minus_cv_accuracy: number;
    train_minus_cv_f1: number;
    train_minus_test_accuracy: number;
    train_minus_test_f1: number;
    cv_minus_train_log_loss: number;
  };
  validation_curve?: ValidationPoint[];
  learning_curve?: LearningPoint[];
  near_duplicates?: {
    ge_0_99: number;
    ge_0_95: number;
    ge_0_90: number;
    ge_0_85: number;
    ge_0_80: number;
    acc_ge_0_90: number | null;
    acc_lt_0_90: number | null;
  };
  error_analysis?: {
    total_errors: number;
    fp: number;
    fn: number;
    min_error_prob: number | null;
    max_error_prob: number | null;
    extreme_confidence_share: number;
    uncertain_count: number;
  };
};

export type EmailProvider = {
  id: string;
  name: string;
  host: string;
  port: number;
  use_ssl: boolean;
  note: string;
};

export type EmailSession = {
  session_id: string;
  email: string;
  host: string;
  port: number;
  use_ssl: boolean;
  folders: string[];
};

export type ClassifiedMessage = {
  uid: string;
  subject: string;
  sender: string;
  recipient: string;
  date: string;
  preview: string;
  body: string;
  attachments: string[];
  analyzed_text: string;
  label: "spam" | "ham";
  spam_probability: number | null;
  total_words: number;
  known_words: number;
  top_reasons: Word[];
  contributions: Record<string, number>;
};

export type ScanResult = {
  folder: string;
  total_in_folder: number;
  scanned: number;
  threshold: number;
  summary: { spam: number; ham: number; unknown: number };
  messages: ClassifiedMessage[];
};

const OFFLINE =
  "Unable to reach the API server. Start it with: uvicorn backend.main:app --reload";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch((e: Error) => {
    throw e.name === "AbortError" ? e : new Error(OFFLINE);
  });
  if (!res.ok) {
    let detail = `Server returned HTTP ${res.status}.`;
    try {
      const body = (await res.json()) as { detail?: string };
      if (typeof body.detail === "string" && body.detail.trim()) detail = body.detail;
    } catch {
      // keep default message
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const getHealth = () => request<{ status: string }>("/api/health");
export const getMetrics = () => request<Metrics>("/api/metrics");
export const getDiagnostics = () => request<Diagnostics>("/api/diagnostics");

export const predict = (text: string, threshold: number, signal?: AbortSignal) =>
  request<Prediction>("/api/predict", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, threshold }),
  });

export const getEmailProviders = () =>
  request<{ providers: EmailProvider[] }>("/api/email/providers");

export const connectEmail = (payload: {
  host: string;
  port: number;
  use_ssl: boolean;
  username: string;
  password: string;
}) =>
  request<EmailSession>("/api/email/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

export const disconnectEmail = (sessionId: string) =>
  request<{ disconnected: boolean }>("/api/email/disconnect", {
    method: "POST",
    headers: { "X-Session-Id": sessionId },
  });

export const scanEmailFolder = (
  sessionId: string,
  payload: { folder: string; limit: number; threshold: number }
) =>
  request<ScanResult>("/api/email/scan", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Session-Id": sessionId,
    },
    body: JSON.stringify(payload),
  });

export const classifyEml = (raw: string, threshold: number) =>
  request<ClassifiedMessage>("/api/email/classify-eml", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raw, threshold }),
  });
