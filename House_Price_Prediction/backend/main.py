from contextlib import asynccontextmanager
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator
from ml.preprocessing.features import RAW_FEATURES  
from ml.utils import load_config

TYPICAL_ERROR = 88_000
state: dict = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    model_path = load_config()["paths"]["best_model"]
    if not model_path.exists():
        raise RuntimeError(f"{model_path} not found. Run: python -m ml.training.train")
    model = joblib.load(model_path)
    state["model"] = model
    encoder = model.regressor_.named_steps["preprocess"].named_transformers_["cat"]
    state["zipcodes"] = sorted(str(z) for z in encoder.categories_[0])
    yield
    state.clear()


app = FastAPI(title="House Price API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class House(BaseModel):
    bedrooms: float = Field(ge=0, le=10)
    bathrooms: float = Field(ge=0, le=8)
    sqft_living: int = Field(ge=300, le=15000)
    sqft_lot: int = Field(ge=500, le=1_000_000)
    floors: float = Field(ge=1, le=3.5)
    waterfront: int = Field(ge=0, le=1)
    view: int = Field(ge=0, le=4)
    condition: int = Field(ge=1, le=5)
    sqft_basement: int = Field(ge=0, le=5000)
    yr_built: int = Field(ge=1900, le=2014)     # the dataset covers sales made in 2014
    yr_renovated: int = Field(ge=0, le=2014)    # 0 = never renovated
    statezip: str

    @model_validator(mode="after")
    def check_consistency(self):
        if self.sqft_basement >= self.sqft_living:
            raise ValueError("sqft_basement must be smaller than sqft_living")
        if self.yr_renovated and self.yr_renovated < self.yr_built:
            raise ValueError("yr_renovated cannot be before yr_built")
        if self.statezip not in state.get("zipcodes", []):
            raise ValueError(f"Unknown statezip '{self.statezip}'. See GET /api/zipcodes")
        return self


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/zipcodes")
def zipcodes():
    return {"zipcodes": state["zipcodes"]}


@app.post("/api/predict")
def predict(house: House):
    row = house.model_dump()
    # The model expects sqft_above (living area above ground); derive it here
    row["sqft_above"] = row["sqft_living"] - row["sqft_basement"]
    df = pd.DataFrame([row])[RAW_FEATURES]

    try:
        price = float(state["model"].predict(df)[0])
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}")

    return {"price": round(price, -2), "typical_error": TYPICAL_ERROR}
