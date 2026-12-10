import pandas as pd
import numpy as np
from .load_data import load_raw_data

def cleaned_data():

    data=load_raw_data()
    # print(data.head(5))

    # Duplicate Data
    # print(f"Total Duplicate Rows: {data.duplicated().sum()}")
    data=data.drop_duplicates()
    data=data.reset_index(drop=True)
    # print(f"Dataset After Removal of Missing Values: \n{data}")

    # Missing Data
    # print(data.isnull().sum())
    # Handling country using mode
    # Handling Price_per_sqft using mean
    mean_price=data['price_per_sqft'].mean()
    data['price_per_sqft']=data['price_per_sqft'].fillna(mean_price)

    # Categorical Data is not useful so remove it
    categorical_features=['date','street','statezip','country','city']
    data=data.drop(columns=categorical_features)
    print(f"Cleaned data:\n {data} \n")
    # print(data.isnull().sum())

    return data
