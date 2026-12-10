import pandas as pd
from .clean_data import cleaned_data


def detect_outliers():

    data = cleaned_data()
    print(f"Duplicate:{data.duplicated().sum()}")
    # Continuous numerical features only
    numerical_features = [
        'price',
        'sqft_living',
        'sqft_lot',
        'sqft_above',
        'sqft_basement',
        'years_since_update',
        'living_per_bedroom',
        'living_to_lot_ratio',
        'log_sqft_lot'
    ]

    numerical_features = [
        col for col in numerical_features if col in data.columns
    ]

    outlier_summary = []

    for col in numerical_features:

        Q1 = data[col].quantile(0.25)
        Q3 = data[col].quantile(0.75)

        IQR = Q3 - Q1

        lower_bound = Q1 - 1.5 * IQR
        upper_bound = Q3 + 1.5 * IQR

        outliers = data[
            (data[col] < lower_bound) |
            (data[col] > upper_bound)
        ]

        count = len(outliers)
        percentage = (count / len(data)) * 100

        outlier_summary.append({
            'Feature': col,
            'Outlier Count': count,
            'Outlier Percentage': round(percentage, 2),
            'Lower Bound': round(lower_bound, 2),
            'Upper Bound': round(upper_bound, 2)
        })

        print(f"\nFeature: {col}")
        print(f"Outliers: {count} ({percentage:.2f}%)")
        print(f"Lower Bound: {lower_bound:.2f}")
        print(f"Upper Bound: {upper_bound:.2f}")

        if count > 0:
            print("Lowest outliers:")
            print(outliers[col].nsmallest(10).to_list())

            print("Highest outliers:")
            print(outliers[col].nlargest(10).to_list())

    summary_df = pd.DataFrame(outlier_summary)

    print("\nSummary")
    print(summary_df.to_string(index=False))

    return data


