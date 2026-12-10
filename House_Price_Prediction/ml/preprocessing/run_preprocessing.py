import joblib
from ..utils import load_config
from .scaling import scaled_data

TARGET = 'price'


def run_preprocessing():

    cfg = load_config()
    out_dir = cfg["paths"]["processed_data"]

    out_dir.mkdir(parents=True, exist_ok=True)

    X_train, X_test, y_train, y_test, scaler, scale_cols = scaled_data()

    # Combine features and target (target stays unscaled)
    train_df = X_train.assign(**{TARGET: y_train.values})
    test_df = X_test.assign(**{TARGET: y_test.values})

    train_df.to_csv(out_dir / "train.csv", index=False)
    test_df.to_csv(out_dir / "test.csv", index=False)

    print(f"Saved: {out_dir / 'train.csv'} {train_df.shape}")
    print(f"Saved: {out_dir / 'test.csv'} {test_df.shape}")


if __name__ == "__main__":
    run_preprocessing()

