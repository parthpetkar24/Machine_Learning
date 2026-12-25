import json
from contextlib import asynccontextmanager
from typing import Any

import joblib
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.email_client import (
    MAX_SCAN_LIMIT,
    PROVIDER_PRESETS,
    EmailConnectionError,
    SessionStore,
    fetch_folder_messages,
    list_folders_and_verify,
    parse_email_message,
)
from ml.preprocessing.text import count_vector
from ml.utils import load_config

state: dict[str, Any] = {}
email_sessions = SessionStore()


@asynccontextmanager
async def lifespan(app: FastAPI):
    paths = load_config()["paths"]
    if not paths["model"].exists() or not paths["metrics"].exists():
        raise RuntimeError(
            "Model files not found. Run: python -m ml.preprocessing.run_preprocessing, "
            "python -m ml.training.train, python -m ml.evaluation.evaluate"
        )
    bundle = joblib.load(paths["model"])
    state["pipeline"] = bundle["pipeline"]
    state["vocab"] = bundle["vocab"]
    state["index"] = {w: i for i, w in enumerate(bundle["vocab"])}
    state["coef"] = bundle["pipeline"].named_steps["clf"].coef_[0]
    state["metrics"] = json.loads(paths["metrics"].read_text())
    diag_path = paths["models_dir"] / "fit_diagnostics.json"
    state["diagnostics"] = json.loads(diag_path.read_text()) if diag_path.exists() else None
    yield
    state.clear()


app = FastAPI(title="Email Spam Detection API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def classify_text(text: str, threshold: float = 0.5) -> dict[str, Any]:
    pipeline, vocab = state["pipeline"], state["vocab"]
    counts, total = count_vector(text, state["index"])

    contrib = pipeline[:-1].transform(counts).toarray()[0] * state["coef"]
    known = int(counts.sum())
    probability = float(pipeline.predict_proba(counts)[0, 1]) if known else None

    return {
        "label": "spam" if known and probability >= threshold else "ham",
        "spam_probability": round(probability, 4) if known else None,
        "threshold": threshold,
        "total_words": total,
        "known_words": known,
        "contributions": {vocab[i]: round(float(contrib[i]), 3) for i in contrib.nonzero()[0]},
    }


def _top_reasons(contributions: dict[str, float], label: str, limit: int = 4) -> list[dict[str, Any]]:
    is_spam = label == "spam"
    items = [(w, wt) for w, wt in contributions.items() if (wt > 0 if is_spam else wt < 0)]
    items.sort(key=lambda pair: pair[1], reverse=is_spam)
    return [{"word": w, "weight": wt} for w, wt in items[:limit]]


class Email(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    threshold: float = Field(default=0.5, gt=0, lt=1)


class ConnectRequest(BaseModel):
    host: str = Field(min_length=1, max_length=255)
    port: int = Field(default=993, ge=1, le=65535)
    use_ssl: bool = True
    username: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=512)


class ScanRequest(BaseModel):
    folder: str = Field(default="INBOX", min_length=1, max_length=255)
    limit: int = Field(default=20, ge=1, le=MAX_SCAN_LIMIT)
    threshold: float = Field(default=0.5, gt=0, lt=1)


class RawEmlRequest(BaseModel):
    raw: str = Field(min_length=1, max_length=500_000)
    threshold: float = Field(default=0.5, gt=0, lt=1)


class DisconnectRequest(BaseModel):
    session_id: str | None = None


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/metrics")
def metrics():
    return state["metrics"]


@app.get("/api/diagnostics")
def diagnostics():
    if state.get("diagnostics") is None:
        return {"available": False}
    return {"available": True, **state["diagnostics"]}


@app.post("/api/predict")
def predict(email: Email):
    return classify_text(email.text, email.threshold)


@app.get("/api/email/providers")
def email_providers():
    return {"providers": PROVIDER_PRESETS}


@app.get("/api/email/session")
def email_session_status(x_session_id: str | None = Header(default=None)):
    session = email_sessions.get(x_session_id)
    if not session:
        return {"connected": False}
    return {
        "connected": True,
        "email": session.username,
        "host": session.host,
        "port": session.port,
        "use_ssl": session.use_ssl,
        "folders": session.folders,
    }


@app.post("/api/email/connect")
def email_connect(req: ConnectRequest):
    host = req.host.strip()
    username = req.username.strip()
    try:
        folders = list_folders_and_verify(host, req.port, req.use_ssl, username, req.password)
    except EmailConnectionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    session = email_sessions.create(host, req.port, req.use_ssl, username, req.password, folders)
    return {
        "session_id": session.session_id,
        "email": session.username,
        "host": session.host,
        "port": session.port,
        "use_ssl": session.use_ssl,
        "folders": session.folders,
    }


@app.post("/api/email/disconnect")
def email_disconnect(
    body: DisconnectRequest | None = None,
    x_session_id: str | None = Header(default=None),
):
    sid = x_session_id or (body.session_id if body else None)
    removed = email_sessions.delete(sid)
    return {"disconnected": removed}


@app.post("/api/email/scan")
def email_scan(req: ScanRequest, x_session_id: str | None = Header(default=None)):
    session = email_sessions.get(x_session_id)
    if not session:
        raise HTTPException(
            status_code=401,
            detail="Email session expired or not connected. Connect your account again.",
        )

    try:
        messages, total_in_folder = fetch_folder_messages(session, req.folder, req.limit)
    except EmailConnectionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    results: list[dict[str, Any]] = []
    spam_count = 0
    ham_count = 0
    unknown_count = 0

    for msg in messages:
        pred = classify_text(msg["combined_text"], req.threshold)
        if pred["known_words"] == 0:
            unknown_count += 1
        elif pred["label"] == "spam":
            spam_count += 1
        else:
            ham_count += 1

        results.append(
            {
                "uid": msg["uid"],
                "subject": msg["subject"],
                "sender": msg["sender"],
                "recipient": msg["recipient"],
                "date": msg["date"],
                "preview": msg["preview"],
                "body": msg["body"],
                "attachments": msg["attachments"],
                "analyzed_text": msg["combined_text"],
                "label": pred["label"],
                "spam_probability": pred["spam_probability"],
                "total_words": pred["total_words"],
                "known_words": pred["known_words"],
                "top_reasons": _top_reasons(pred["contributions"], pred["label"]),
                "contributions": pred["contributions"],
            }
        )

    return {
        "folder": req.folder,
        "total_in_folder": total_in_folder,
        "scanned": len(results),
        "threshold": req.threshold,
        "summary": {
            "spam": spam_count,
            "ham": ham_count,
            "unknown": unknown_count,
        },
        "messages": results,
    }


@app.post("/api/email/classify-eml")
def classify_eml(req: RawEmlRequest):
    msg = parse_email_message(req.raw.encode("utf-8", errors="replace"), uid="eml-upload")
    pred = classify_text(msg["combined_text"], req.threshold)
    return {
        "uid": msg["uid"],
        "subject": msg["subject"],
        "sender": msg["sender"],
        "recipient": msg["recipient"],
        "date": msg["date"],
        "preview": msg["preview"],
        "body": msg["body"],
        "attachments": msg["attachments"],
        "analyzed_text": msg["combined_text"],
        "label": pred["label"],
        "spam_probability": pred["spam_probability"],
        "threshold": pred["threshold"],
        "total_words": pred["total_words"],
        "known_words": pred["known_words"],
        "top_reasons": _top_reasons(pred["contributions"], pred["label"]),
        "contributions": pred["contributions"],
    }
