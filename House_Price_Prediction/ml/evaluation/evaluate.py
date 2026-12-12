import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (mean_absolute_error, mean_squared_error, median_absolute_error, r2_score, root_mean_squared_error)
from ..training.train import trained_models
from ..utils import load_config
from .load_test_data import load_test_data


def regression_metrics(y_true, y_pred):
    return {
        "MSE": mean_squared_error(y_true, y_pred),
        "MAE": mean_absolute_error(y_true, y_pred),
        "Median AE": median_absolute_error(y_true, y_pred),
        "RMSE": root_mean_squared_error(y_true, y_pred),
        "R2": r2_score(y_true, y_pred),
        "R2 (log price)": r2_score(np.log1p(y_true), np.log1p(y_pred)),
    }


def evaluate_models():
    X_test, y_test = load_test_data()
    models = trained_models()
    rows = []
    for name, model in models.items():
        y_pred = model.predict(X_test)
        rows.append({"Model": name, **regression_metrics(y_test, y_pred)})
    results = pd.DataFrame(rows).sort_values("MAE").reset_index(drop=True)
    print("\nTest-set evaluation (for reporting only - do NOT choose the model from this table;")
    print("the model saved by ml.training.train is selected using cross-validation):")
    print(results.to_string(index=False, float_format=lambda v: f"{v:,.3f}" if abs(v) < 10 else f"{v:,.0f}"))

    # Final Model
    best_path = load_config()["paths"]["best_model"]
    if best_path.exists():
        saved = joblib.load(best_path)
        m = regression_metrics(y_test, saved.predict(X_test))
        print("\nSaved model (final test result):")
        print({k: round(float(v), 3) for k, v in m.items()})
    return results


if __name__ == "__main__":
    evaluate_models()
