import pandas as pd


def remove_price_outliers(data: pd.DataFrame, min_price: float, max_price: float) -> pd.DataFrame:
    # Rows whose target price is very small or extremely large.
    before = len(data)
    data = data[(data['price'] >= min_price) & (data['price'] <= max_price)]
    print(f"Removed {before - len(data)} price outliers (kept {min_price:,.0f} - {max_price:,.0f})")
    return data.reset_index(drop=True)


def detect_outliers(data: pd.DataFrame = None):
    if data is None:
        from .clean_data import cleaned_data   
        data = cleaned_data()

    # Only columns that exist in the cleaned data
    numerical_features = [
        'price', 'sqft_living', 'sqft_lot', 'sqft_above', 'sqft_basement',
        'bedrooms', 'bathrooms', 'floors',
    ]
    numerical_features = [col for col in numerical_features if col in data.columns]

    outlier_summary = []

    for col in numerical_features:
        Q1 = data[col].quantile(0.25)
        Q3 = data[col].quantile(0.75)
        IQR = Q3 - Q1

        lower_bound = Q1 - 1.5 * IQR
        upper_bound = Q3 + 1.5 * IQR

        outliers = data[(data[col] < lower_bound) | (data[col] > upper_bound)]
        count = len(outliers)
        percentage = (count / len(data)) * 100

        outlier_summary.append({
            'Feature': col,
            'Outlier Count': count,
            'Outlier Percentage': round(percentage, 2),
            'Lower Bound': round(lower_bound, 2),
            'Upper Bound': round(upper_bound, 2),
            'Lowest': outliers[col].nsmallest(3).to_list(),
            'Highest': outliers[col].nlargest(3).to_list(),
        })

    summary_df = pd.DataFrame(outlier_summary)
    print(summary_df.to_string(index=False))

    return summary_df
