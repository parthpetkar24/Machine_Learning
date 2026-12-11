from ..training import trained_models
from .load_test_data import load_test_data
from sklearn.metrics import mean_squared_error,mean_absolute_error,root_mean_squared_error,r2_score
import joblib

def evaluate_models():

    X_test,y_test=load_test_data()

    regressor,dtr,svmr,knnr,rfr,xgbr=trained_models()

    # Linear Regression Model Evaluation
    y_regressor_pred=regressor.predict(X_test)
    print("Linear Regression Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_regressor_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_regressor_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_regressor_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_regressor_pred,y_test)}\n")

    # DecisionTree Regression Model Evaluation
    y_dtr_pred=dtr.predict(X_test)
    print("DecisionTree Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_dtr_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_dtr_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_dtr_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_dtr_pred,y_test)}\n")

    #  SVM Regression Model Evaluation
    y_svmr_pred=svmr.predict(X_test)
    print("SVM Regression Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_svmr_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_svmr_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_svmr_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_svmr_pred,y_test)}\n")

    # kNN Regression Model Evaluation
    y_knnr_pred=knnr.predict(X_test)
    print("kNN Regression Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_knnr_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_knnr_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_knnr_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_knnr_pred,y_test)}\n")

    # RandomForest Regression Model Evaluation
    y_rfr_pred=rfr.predict(X_test)
    print("RandomForest Regression Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_rfr_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_rfr_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_rfr_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_rfr_pred,y_test)}\n")

    # XGBoost Regression Model Evaluation
    y_xgbr_pred=xgbr.predict(X_test)
    print("XGBoost Regression Model Evaluation:")
    print(f"MSE: {mean_squared_error(y_xgbr_pred,y_test)}")
    print(f"MAE: {mean_absolute_error(y_xgbr_pred,y_test)}")
    print(f"RMSE: {root_mean_squared_error(y_xgbr_pred,y_test)}")
    print(f"R2 Score: {r2_score(y_xgbr_pred,y_test)}")

if __name__=="__main__":
    evaluate_models()