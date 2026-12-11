import pandas as pd 
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor
from sklearn.svm import SVR
from sklearn.neighbors import KNeighborsRegressor
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor
from sklearn.model_selection import cross_val_score, KFold
from .load_training_data import load_training_data

def trained_models():
    X_train,y_train=load_training_data()

    cv = KFold(n_splits=5,shuffle=True,random_state=42)

    # Linear Regression Model
    regressor=LinearRegression()
    regressor.fit(X_train,y_train)

    # Decision Tree Regressor
    dtr=DecisionTreeRegressor(criterion='squared_error',max_depth=8,random_state=35)
    dtr.fit(X_train,y_train)

    # SVM Regression
    svmr=SVR(kernel='rbf', C=100, epsilon=0.1)
    svmr.fit(X_train,y_train)

    # KNN
    knnr=KNeighborsRegressor(n_neighbors=5,weights='distance',algorithm='auto',metric='minkowski',p=2)
    knnr.fit(X_train,y_train)

    # RandomForst
    rfr=RandomForestRegressor(n_estimators=200,criterion='squared_error' ,max_depth=None,min_samples_split=5,min_samples_leaf=2,max_features=1.0,random_state=42,n_jobs=-1)
    rfr.fit(X_train,y_train)

    # XGBoost
    xgbr=XGBRegressor(n_estimators=100,learning_rate=0.1,max_depth=6,min_child_weight=1,subsample=0.8,colsample_bytree=0.8,gamma=0,reg_alpha=0,reg_lambda=1,objective='reg:squarederror',random_state=42)
    xgbr.fit(X_train,y_train)

    # models = {
    # "Linear Regression": regressor,
    # "Decision Tree": dtr,
    # "SVM": svmr,
    # "KNN": knnr,
    # "Random Forest": rfr,
    # "XGBoost": xgbr
    # }

    # for name, model in models.items():

    #     scores = cross_val_score(
    #         model,
    #         X_train,
    #         y_train,
    #         cv=cv,
    #         scoring='r2'
    #     )

    #     print(f"\n{name}")
    #     print("Fold Scores:", scores)
    #     print("Mean R2:", scores.mean())
    #     print("Standard Deviation:", scores.std())

    print("Model Trained Successfully!")
    return regressor,dtr,svmr,knnr,rfr,xgbr

