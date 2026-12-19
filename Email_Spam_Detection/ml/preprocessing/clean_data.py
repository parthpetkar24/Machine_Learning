import pandas as pd
from ..utils import load_config
from .load_data import load_raw_data


def cleaned_data() -> pd.DataFrame:
    settings = load_config()["settings"]
    data = load_raw_data().drop(columns=settings["id_column"])
    before = len(data)
    data = data.drop_duplicates().reset_index(drop=True)
    print(f"Dropped {before - len(data)} duplicate emails, {len(data)} left")
    return data
