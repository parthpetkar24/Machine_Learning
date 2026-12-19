import pandas as pd
from ..utils import load_config


def load_training_data():
    cfg = load_config()
    target = cfg["settings"]["target"]
    df = pd.read_csv(cfg["paths"]["training_data"])
    return df.drop(columns=target), df[target]
