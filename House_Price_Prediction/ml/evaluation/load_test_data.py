import pandas as pd
from ..utils import load_config

def load_test_data():
    cfg=load_config()

    test_data=pd.read_csv(cfg['paths']['testing_data'])

    X_test=test_data.drop('price',axis=1)
    y_test=test_data['price']

    return X_test,y_test