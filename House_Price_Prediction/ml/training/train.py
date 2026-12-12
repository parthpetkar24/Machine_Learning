import sys
import joblib
import numpy as np
import pandas as pd
from sklearn.compose import TransformedTargetRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold, RandomizedSearchCV, cross_validate
from sklearn.neighbors import KNeighborsRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor
from xgboost import XGBRegressor
from ..preprocessing.features import add_features
from ..preprocessing.scaling import build_preprocessor
from ..utils import load_config
from .load_training_data import load_training_data


def make_pipeline(estimator):
    return TransformedTargetRegressor(
        regressor=Pipeline([
            ("features", FunctionTransformer(add_features)),
            ("preprocess", build_preprocessor()),
            ("model", estimator),
        ]),
        func=np.log1p,
        inverse_func=np.expm1,
    )


def build_models():
    return {
        "Ridge Regression": make_pipeline(Ridge(alpha=1.0)),
        "Decision Tree": make_pipeline(DecisionTreeRegressor(max_depth=8, min_samples_leaf=5, random_state=35)),
        "SVM": make_pipeline(SVR(kernel='rbf', C=3, epsilon=0.1)),
        "KNN": make_pipeline(KNeighborsRegressor(n_neighbors=10, weights='distance')),
        "Random Forest": make_pipeline(RandomForestRegressor(n_estimators=300, min_samples_split=5, min_samples_leaf=2, random_state=42, n_jobs=-1)),
        "XGBoost": make_pipeline(XGBRegressor(n_estimators=800, learning_rate=0.05, max_depth=4, min_child_weight=3, subsample=0.7, colsample_bytree=0.6, objective='reg:squarederror', random_state=42)),
    }


def cross_validate_models(models=None):
    cfg = load_config()["settings"]
    X_train, y_train = load_training_data()
    models = models or build_models()

    cv = KFold(n_splits=cfg["cv_folds"], shuffle=True, random_state=cfg["random_state"])
    rows = []
    for name, model in models.items():
        res = cross_validate(model, X_train, y_train, cv=cv, n_jobs=-1,
                             scoring=["r2", "neg_mean_absolute_error", "neg_root_mean_squared_error"])
        rows.append({
            "Model": name,
            "CV R2 mean": res["test_r2"].mean(),
            "CV R2 std": res["test_r2"].std(),
            "CV MAE": -res["test_neg_mean_absolute_error"].mean(),
            "CV RMSE": -res["test_neg_root_mean_squared_error"].mean(),
        })

    results = pd.DataFrame(rows).sort_values("CV RMSE").reset_index(drop=True)
    print("\nCross-validation (training set only):")
    print(results.to_string(index=False, float_format=lambda v: f"{v:,.3f}" if abs(v) < 10 else f"{v:,.0f}"))
    return results


def trained_models():
    X_train, y_train = load_training_data()
    models = build_models()
    for model in models.values():
        model.fit(X_train, y_train)
    print("Model Trained Successfully!")
    return models


def tune_xgboost(n_iter=30):
    cfg = load_config()["settings"]
    X_train, y_train = load_training_data()
    grid = {
        "regressor__model__n_estimators": [300, 500, 800, 1200],
        "regressor__model__learning_rate": [0.02, 0.03, 0.05, 0.1],
        "regressor__model__max_depth": [3, 4, 5, 6],
        "regressor__model__min_child_weight": [1, 3, 5],
        "regressor__model__subsample": [0.7, 0.8, 1.0],
        "regressor__model__colsample_bytree": [0.6, 0.8, 1.0],
    }
    search = RandomizedSearchCV(
        make_pipeline(XGBRegressor(random_state=42)), grid, n_iter=n_iter,
        cv=KFold(cfg["cv_folds"], shuffle=True, random_state=cfg["random_state"]),
        scoring="neg_mean_absolute_error", random_state=42, n_jobs=-1,
    ).fit(X_train, y_train)
    print("Best CV MAE:", f"{-search.best_score_:,.0f}")
    print("Best params:", search.best_params_)
    return search.best_params_


def save_best_model():
    cfg = load_config()
    X_train, y_train = load_training_data()

    results = cross_validate_models()
    best_name = results.loc[0, "Model"]

    best_model = build_models()[best_name].fit(X_train, y_train)

    cfg["paths"]["models_dir"].mkdir(parents=True, exist_ok=True)
    joblib.dump(best_model, cfg["paths"]["best_model"])
    print(f"\nSaved '{best_name}' pipeline to {cfg['paths']['best_model']}")
    return best_name, best_model


if __name__ == "__main__":
    if "--tune" in sys.argv:
        tune_xgboost()
    else:
        save_best_model()
