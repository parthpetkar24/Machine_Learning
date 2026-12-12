from sklearn.model_selection import train_test_split
from ..utils import load_config
from .clean_data import cleaned_data, TARGET


def run_preprocessing():
    cfg = load_config()
    settings = cfg["settings"]
    out_dir = cfg["paths"]["processed_data"]
    out_dir.mkdir(parents=True, exist_ok=True)

    data = cleaned_data()

    train_df, test_df = train_test_split(
        data, test_size=settings["test_size"], random_state=settings["random_state"]
    )

    train_df.to_csv(out_dir / "train.csv", index=False)
    test_df.to_csv(out_dir / "test.csv", index=False)

    print(f"Saved: {out_dir / 'train.csv'} {train_df.shape}")
    print(f"Saved: {out_dir / 'test.csv'} {test_df.shape}")


if __name__ == "__main__":
    run_preprocessing()
