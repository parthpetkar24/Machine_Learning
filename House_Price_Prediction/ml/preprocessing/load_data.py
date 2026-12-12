import pandas as pd
from ..utils import load_config

# Load both datasets
def load_raw_data():
    cfg=load_config()

    df=pd.read_csv(cfg["paths"]["raw_data1"])
    # print(f"Dataset 1:\n{df1}")

    return df
