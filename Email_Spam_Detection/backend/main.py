import json
from contextlib import asynccontextmanager

import joblib
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ml.preprocessing.text import count_vector
from ml.utils import load_config

state: dict = {}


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
    yield
    state.clear()


app = FastAPI(title="Email Spam Detection API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class Email(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    threshold: float = Field(default=0.5, gt=0, lt=1)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/metrics")
def metrics():
    return state["metrics"]


@app.post("/api/predict")
def predict(email: Email):
    pipeline, vocab = state["pipeline"], state["vocab"]
    counts, total = count_vector(email.text, state["index"])

    contrib = pipeline[:-1].transform(counts).toarray()[0] * state["coef"]
    known = int(counts.sum())
    probability = float(pipeline.predict_proba(counts)[0, 1]) if known else None

    return {
        "label": "spam" if known and probability >= email.threshold else "ham",
        "spam_probability": round(probability, 4) if known else None,
        "threshold": email.threshold,
        "total_words": total,
        "known_words": known,
        "contributions": {vocab[i]: round(float(contrib[i]), 3) for i in contrib.nonzero()[0]},
    }
