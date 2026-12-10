import pandas as pd
from ..utils import load_config

# Load both datasets
def load_raw_data():
    cfg=load_config()

    df1=pd.read_csv(cfg["paths"]["raw_data1"])
    # print(f"Dataset 1:\n{df1}")

    df2=pd.read_csv(cfg["paths"]["raw_data2"])
    # print(f"Dataset 2:\n{df2}")

    # Concat both files
    df = pd.concat([df1, df2], ignore_index=True)
    # print(f"Final Dataset :\n{df}")

    return df
