import pandas as pd
from ..utils import load_config


def load_raw_data() -> pd.DataFrame:
    return pd.read_csv(load_config()["paths"]["raw_data"])
