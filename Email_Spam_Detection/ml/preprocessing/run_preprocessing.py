from sklearn.model_selection import train_test_split
from ..utils import load_config
from .clean_data import cleaned_data


def run_preprocessing():
    cfg = load_config()
    settings = cfg["settings"]
    out_dir = cfg["paths"]["processed_data"]
    out_dir.mkdir(parents=True, exist_ok=True)

    data = cleaned_data()
    train_df, test_df = train_test_split(
        data,
        test_size=settings["test_size"],
        random_state=settings["random_state"],
        stratify=data[settings["target"]],
    )

    train_df.to_csv(cfg["paths"]["training_data"], index=False)
    test_df.to_csv(cfg["paths"]["testing_data"], index=False)
    print(f"train {train_df.shape}, test {test_df.shape}")


if __name__ == "__main__":
    run_preprocessing()
