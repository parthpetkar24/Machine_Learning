import json
import joblib
import numpy as np
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score

from ..utils import load_config
from .load_test_data import load_test_data


def evaluate():
    cfg = load_config()
    bundle = joblib.load(cfg["paths"]["model"])
    pipeline, vocab = bundle["pipeline"], bundle["vocab"]

    X_test, y_test = load_test_data()
    pred = pipeline.predict(X_test.to_numpy())
    proba = pipeline.predict_proba(X_test.to_numpy())[:, 1]
    tn, fp, fn, tp = confusion_matrix(y_test, pred).ravel()

    coef = pipeline.named_steps["clf"].coef_[0]
    n = cfg["settings"]["top_words"]
    common = (X_test > 0).mean().to_numpy() >= 0.5
    short = np.array([len(w) < 3 for w in vocab])
    order = np.argsort(np.where(common | short, 0, coef))
    words = lambda idx: [{"word": vocab[i], "weight": round(float(coef[i]), 3)} for i in idx]

    metrics = {
        "accuracy": accuracy_score(y_test, pred),
        "precision": precision_score(y_test, pred),
        "recall": recall_score(y_test, pred),
        "f1": f1_score(y_test, pred),
        "roc_auc": roc_auc_score(y_test, proba),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "test_size": int(len(y_test)),
        "vocab_size": len(vocab),
        "C": float(pipeline.named_steps["clf"].C),
        "spam_words": words(order[::-1][:n]),
        "ham_words": words(order[:n]),
    }
    metrics = {k: (round(v, 4) if isinstance(v, float) else v) for k, v in metrics.items()}

    with open(cfg["paths"]["metrics"], "w") as f:
        json.dump(metrics, f, indent=2)
    print(json.dumps({k: v for k, v in metrics.items() if k not in ("spam_words", "ham_words")}, indent=2))


if __name__ == "__main__":
    evaluate()
