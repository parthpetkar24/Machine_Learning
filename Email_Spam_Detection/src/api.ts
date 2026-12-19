export type Word = { word: string; weight: number };

export type Prediction = {
  label: "spam" | "ham";
  spam_probability: number | null;
  total_words: number;
  known_words: number;
  contributions: Record<string, number>;
};

export type Metrics = {
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  confusion: { tn: number; fp: number; fn: number; tp: number };
  test_size: number;
  vocab_size: number;
  spam_words: Word[];
  ham_words: Word[];
};

const OFFLINE = "Can't reach the backend. Start it with: uvicorn backend.main:app --reload";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch((e: Error) => {
    throw e.name === "AbortError" ? e : new Error(OFFLINE);
  });
  if (!res.ok) throw new Error(`The server answered ${res.status}. Try a shorter email.`);
  return res.json() as Promise<T>;
}

export const getMetrics = () => request<Metrics>("/api/metrics");

export const predict = (text: string, signal: AbortSignal) =>
  request<Prediction>("/api/predict", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
