import pandas as pd
from ..utils import load_config

def load_training_data():
    cfg=load_config()

    training_data=pd.read_csv(cfg["paths"]["training_data"])

    X_train=training_data.drop('price',axis=1)
    y_train=training_data['price']

    # print(X_train,"\n",y_train)

    return X_train,y_train
