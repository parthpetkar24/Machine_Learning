import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.pipeline import Pipeline

from ..utils import load_config
from .load_training_data import load_training_data


def build_pipeline() -> Pipeline:
    return Pipeline([
        ("tfidf", TfidfTransformer(norm=None, sublinear_tf=True)),
        ("clf", LogisticRegression(max_iter=2000)),
    ])


def train_model():
    cfg = load_config()
    settings = cfg["settings"]
    X_train, y_train = load_training_data()
    vocab = list(X_train.columns)

    search = GridSearchCV(
        build_pipeline(),
        {"clf__C": settings["c_grid"], "clf__class_weight": [None, "balanced"]},
        cv=StratifiedKFold(settings["cv_folds"], shuffle=True, random_state=settings["random_state"]),
        scoring="f1",
        n_jobs=-1,
    ).fit(X_train.to_numpy(), y_train)

    table = pd.DataFrame(search.cv_results_)[["param_clf__C", "param_clf__class_weight", "mean_test_score", "std_test_score"]]
    print(table.sort_values("mean_test_score", ascending=False).head(6).to_string(index=False))
    print("Best:", search.best_params_, f"CV F1 {search.best_score_:.4f}")

    cfg["paths"]["models_dir"].mkdir(parents=True, exist_ok=True)
    joblib.dump({"pipeline": search.best_estimator_, "vocab": vocab}, cfg["paths"]["model"])
    print("Saved", cfg["paths"]["model"])


if __name__ == "__main__":
    train_model()
