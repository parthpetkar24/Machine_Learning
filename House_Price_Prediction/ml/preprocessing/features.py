import numpy as np
import pandas as pd

# Raw columns the model needs. The backend only has to send these.
RAW_FEATURES = [
    'bedrooms', 'bathrooms', 'sqft_living', 'sqft_lot', 'floors', 'waterfront',
    'view', 'condition', 'sqft_above', 'sqft_basement', 'yr_built',
    'yr_renovated', 'statezip',
]

# data.csv contains sales from 2014, so ages are measured relative to that year
REFERENCE_YEAR = 2014

CAPS = {'sqft_living': 6000, 'sqft_above': 6000, 'sqft_basement': 3000,
        'bedrooms': 8, 'bathrooms': 6, 'sqft_lot': 500000}

NUMERIC_FEATURES = [
    'bedrooms', 'bathrooms', 'sqft_living', 'log_sqft_lot', 'floors', 'view', 'condition',
    'sqft_above', 'sqft_basement', 'house_age', 'years_since_update', 'living_per_bedroom',
]
BINARY_FEATURES = ['waterfront', 'was_renovated', 'has_basement']
CATEGORICAL_FEATURES = ['statezip']


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    for col, cap in CAPS.items():
        df[col] = df[col].clip(upper=cap)
    last_update = df['yr_renovated'].where(df['yr_renovated'] > 0, df['yr_built'])

    df['house_age'] = REFERENCE_YEAR - df['yr_built']
    df['was_renovated'] = (df['yr_renovated'] > 0).astype(int)
    df['years_since_update'] = REFERENCE_YEAR - last_update
    df['has_basement'] = (df['sqft_basement'] > 0).astype(int)
    df['living_per_bedroom'] = df['sqft_living'] / df['bedrooms'].clip(lower=1)
    df['log_sqft_lot'] = np.log1p(df['sqft_lot'])

    return df[NUMERIC_FEATURES + BINARY_FEATURES + CATEGORICAL_FEATURES]
