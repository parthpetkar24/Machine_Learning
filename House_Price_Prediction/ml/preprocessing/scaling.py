from .clean_data import cleaned_data
import pandas as pd
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split

def scaled_data():
    data=cleaned_data()
    data = data.drop(columns=['price_per_sqft'], errors='ignore') # Can cause leakage
    # print(data.columns)
    X=data.drop('price',axis=1)
    y=data['price']
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    scale_cols = [
        col for col in X_train.select_dtypes(include='number').columns
        if X_train[col].nunique() > 2
    ]
    scaler = StandardScaler()
    X_train[scale_cols] = scaler.fit_transform(X_train[scale_cols])   
    X_test[scale_cols] = scaler.transform(X_test[scale_cols]) 

    return X_train, X_test, y_train, y_test, scaler, scale_cols
    