from ..utils import load_config
from .load_data import load_raw_data
from .outliers import remove_price_outliers
from .features import RAW_FEATURES

TARGET = 'price'


def cleaned_data():
    cfg = load_config()
    settings = cfg["settings"]

    data = load_raw_data()

    # Duplicate rows
    data = data.drop_duplicates().reset_index(drop=True)

    # Invalid / extreme target values (price = 0, a 26.5M price on a 1,180 sqft house, ...)
    data = remove_price_outliers(data, settings["min_price"], settings["max_price"])

    # Only the raw model inputs + target.
    data = data[RAW_FEATURES + [TARGET]]

    print(f"Cleaned data: {data.shape}")
    return data
