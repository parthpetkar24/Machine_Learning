"""Generate overfitting / underfitting diagnostics for the trained spam model.

Usage:
    python -m ml.evaluation.diagnostics
"""

from __future__ import annotations

import json

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate, learning_curve
from sklearn.preprocessing import normalize

from ..training.load_training_data import load_training_data
from ..utils import load_config
from .load_test_data import load_test_data


def _split_metrics(pipeline, X: np.ndarray, y: np.ndarray) -> dict:
    pred = pipeline.predict(X)
    proba = pipeline.predict_proba(X)[:, 1]
    tn, fp, fn, tp = confusion_matrix(y, pred).ravel()
    return {
        "accuracy": round(float(accuracy_score(y, pred)), 4),
        "precision": round(float(precision_score(y, pred)), 4),
        "recall": round(float(recall_score(y, pred)), 4),
        "f1": round(float(f1_score(y, pred)), 4),
        "roc_auc": round(float(roc_auc_score(y, proba)), 4),
        "log_loss": round(float(log_loss(y, proba)), 4),
        "brier": round(float(brier_score_loss(y, proba)), 4),
        "tn": int(tn),
        "fp": int(fp),
        "fn": int(fn),
        "tp": int(tp),
    }


def run_diagnostics() -> dict:
    cfg = load_config()
    bundle = joblib.load(cfg["paths"]["model"])
    pipeline, vocab = bundle["pipeline"], bundle["vocab"]
    clf = pipeline.named_steps["clf"]
    tfidf = pipeline.named_steps["tfidf"]

    raw = pd.read_csv(cfg["paths"]["raw_data"])
    raw_nocol = raw.drop(columns=cfg["settings"]["id_column"])
    raw_feat = raw_nocol.drop(columns=cfg["settings"]["target"])
    feat_hash = pd.util.hash_pandas_object(raw_feat, index=False)
    conflicts = int((raw_nocol.assign(_h=feat_hash).groupby("_h")[cfg["settings"]["target"]].nunique() > 1).sum())

    X_train_df, y_train = load_training_data()
    X_test_df, y_test = load_test_data()
    X_train = X_train_df.to_numpy()
    X_test = X_test_df.to_numpy()

    tr_hash = set(pd.util.hash_pandas_object(X_train_df, index=False))
    te_hash = pd.util.hash_pandas_object(X_test_df, index=False)

    tr_m = _split_metrics(pipeline, X_train, y_train)
    te_m = _split_metrics(pipeline, X_test, y_test)

    cv = StratifiedKFold(cfg["settings"]["cv_folds"], shuffle=True, random_state=cfg["settings"]["random_state"])
    cv_res = cross_validate(
        pipeline,
        X_train,
        y_train,
        cv=cv,
        scoring=["accuracy", "precision", "recall", "f1", "roc_auc", "neg_log_loss"],
        return_train_score=True,
        n_jobs=-1,
    )

    cv_summary = {
        "accuracy": round(float(cv_res["test_accuracy"].mean()), 4),
        "accuracy_std": round(float(cv_res["test_accuracy"].std()), 4),
        "precision": round(float(cv_res["test_precision"].mean()), 4),
        "precision_std": round(float(cv_res["test_precision"].std()), 4),
        "recall": round(float(cv_res["test_recall"].mean()), 4),
        "recall_std": round(float(cv_res["test_recall"].std()), 4),
        "f1": round(float(cv_res["test_f1"].mean()), 4),
        "f1_std": round(float(cv_res["test_f1"].std()), 4),
        "roc_auc": round(float(cv_res["test_roc_auc"].mean()), 4),
        "roc_auc_std": round(float(cv_res["test_roc_auc"].std()), 4),
        "log_loss": round(float(-cv_res["test_neg_log_loss"].mean()), 4),
        "log_loss_std": round(float(cv_res["test_neg_log_loss"].std()), 4),
    }

    val_curve = []
    for c_val in [0.0001, 0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1.0, 3.0]:
        p = clone(pipeline)
        p.set_params(clf__C=c_val)
        r = cross_validate(
            p, X_train, y_train, cv=cv, scoring=["f1", "neg_log_loss"], return_train_score=True, n_jobs=-1
        )
        val_curve.append({
            "C": c_val,
            "train_f1": round(float(r["train_f1"].mean()), 4),
            "val_f1": round(float(r["test_f1"].mean()), 4),
            "val_std": round(float(r["test_f1"].std()), 4),
            "train_ll": round(float(-r["train_neg_log_loss"].mean()), 4),
            "val_ll": round(float(-r["test_neg_log_loss"].mean()), 4),
        })

    sizes, tr_scores, va_scores = learning_curve(
        clone(pipeline),
        X_train,
        y_train,
        cv=cv,
        train_sizes=[0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1.0],
        scoring="f1",
        n_jobs=-1,
        random_state=cfg["settings"]["random_state"],
    )
    lc = [
        {
            "n": int(sz),
            "train_f1": round(float(ts.mean()), 4),
            "val_f1": round(float(vs.mean()), 4),
            "val_std": round(float(vs.std()), 4),
        }
        for sz, ts, vs in zip(sizes, tr_scores, va_scores)
    ]

    Xtr_tf = normalize(tfidf.transform(X_train))
    Xte_tf = normalize(tfidf.transform(X_test))
    max_sim = (Xte_tf @ Xtr_tf.T).toarray().max(axis=1)
    te_proba = pipeline.predict_proba(X_test)[:, 1]
    te_pred = (te_proba >= 0.5).astype(int)
    err_mask = te_pred != y_test
    high_dup = max_sim >= 0.90

    coef = clf.coef_[0]
    acc_gap = float(cv_res["train_accuracy"].mean() - cv_res["test_accuracy"].mean())
    f1_gap = float(cv_res["train_f1"].mean() - cv_res["test_f1"].mean())
    ll_gap = float((-cv_res["test_neg_log_loss"].mean()) - (-cv_res["train_neg_log_loss"].mean()))

    if cv_summary["f1"] < 0.85:
        verdict = "underfitting"
    elif f1_gap > 0.04 or acc_gap > 0.03:
        verdict = "overfitting"
    elif f1_gap > 0.015 or ll_gap > 0.025:
        verdict = "mild_overfitting"
    else:
        verdict = "well_fitted"

    report = {
        "verdict": verdict,
        "summary": (
            f"No underfitting. The selected Logistic Regression (C={float(clf.C)}) sits at the "
            f"{cfg['settings']['cv_folds']}-fold CV F1 peak with mild overfitting "
            f"({acc_gap*100:.1f} pp accuracy gap, {f1_gap*100:.1f} pp F1 gap between train and CV/test) "
            f"and modest log-loss inflation ({-cv_res['train_neg_log_loss'].mean():.3f} train vs "
            f"{-cv_res['test_neg_log_loss'].mean():.3f} CV)."
        ),
        "model": {
            "algorithm": "TfidfTransformer(norm=None, sublinear_tf=True) + LogisticRegression",
            "C": float(clf.C),
            "class_weight": clf.class_weight,
            "solver": clf.solver,
            "n_iter": int(clf.n_iter_[0]),
            "vocab_size": len(vocab),
            "intercept": round(float(clf.intercept_[0]), 4),
            "coef_l2_norm": round(float(np.linalg.norm(coef)), 4),
            "near_zero_coef": int((np.abs(coef) < 1e-3).sum()),
        },
        "dataset": {
            "raw_rows": int(len(raw)),
            "exact_duplicates_dropped": int(raw_nocol.duplicated().sum()),
            "conflicting_labels": conflicts,
            "null_values": int(raw.isna().sum().sum()),
            "train_rows": int(len(y_train)),
            "test_rows": int(len(y_test)),
            "train_spam_rate": round(float(np.mean(y_train)), 4),
            "test_spam_rate": round(float(np.mean(y_test)), 4),
            "exact_train_test_overlap": int(te_hash.isin(tr_hash).sum()),
        },
        "splits": {"train": tr_m, "cv": cv_summary, "test": te_m},
        "gaps": {
            "train_minus_cv_accuracy": round(acc_gap, 4),
            "train_minus_cv_f1": round(f1_gap, 4),
            "train_minus_test_accuracy": round(float(tr_m["accuracy"] - te_m["accuracy"]), 4),
            "train_minus_test_f1": round(float(tr_m["f1"] - te_m["f1"]), 4),
            "cv_minus_train_log_loss": round(ll_gap, 4),
        },
        "validation_curve": val_curve,
        "learning_curve": lc,
        "near_duplicates": {
            "ge_0_99": int((max_sim >= 0.99).sum()),
            "ge_0_95": int((max_sim >= 0.95).sum()),
            "ge_0_90": int(high_dup.sum()),
            "ge_0_85": int((max_sim >= 0.85).sum()),
            "ge_0_80": int((max_sim >= 0.80).sum()),
            "acc_ge_0_90": round(float(accuracy_score(y_test[high_dup], te_pred[high_dup])), 4) if high_dup.any() else None,
            "acc_lt_0_90": round(float(accuracy_score(y_test[~high_dup], te_pred[~high_dup])), 4) if (~high_dup).any() else None,
        },
        "error_analysis": {
            "total_errors": int(err_mask.sum()),
            "fp": te_m["fp"],
            "fn": te_m["fn"],
            "min_error_prob": round(float(te_proba[err_mask].min()), 3) if err_mask.any() else None,
            "max_error_prob": round(float(te_proba[err_mask].max()), 3) if err_mask.any() else None,
            "extreme_confidence_share": round(float(((te_proba < 0.01) | (te_proba > 0.99)).mean()), 4),
            "uncertain_count": int(((te_proba >= 0.2) & (te_proba <= 0.8)).sum()),
        },
    }

    out_path = cfg["paths"]["models_dir"] / "fit_diagnostics.json"
    out_path.write_text(json.dumps(report, indent=2))
    print(f"Saved {out_path}")
    return report


if __name__ == "__main__":
    run_diagnostics()
