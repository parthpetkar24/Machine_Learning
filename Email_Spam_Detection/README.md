# Email Spam Detection: Backend

FastAPI service and training code for a Logistic Regression spam classifier.
The React frontend lives in the sibling `Email_Spam_Detection_Frontend` project.

## Dataset

`ml/data/raw_data/emails.csv` has 5,172 emails. Each row holds how many times each of
3,000 common words appears in the email, plus a `Prediction` column (1 = spam, 0 = not spam).
After removing 541 duplicate rows, 4,631 emails remain and are split 80/20 with stratification.

## Model

`TfidfTransformer(norm=None, sublinear_tf=True)` followed by `LogisticRegression`.
`C` and `class_weight` are picked with 5-fold stratified cross-validation on the training set (scored by F1).

L2 row normalisation scored slightly higher in cross-validation (F1 0.9745 against 0.9720), but it made
short pasted emails look far less spammy than they are, so it is left out.

Test set results (927 emails the model never saw during training):

| Accuracy | Precision | Recall | F1 | ROC AUC |
|---|---|---|---|---|
| 98.1% | 96.9% | 96.9% | 96.9% | 0.999 |

The probability for any prediction is `sigmoid(intercept + sum of word contributions)`.
The API returns every word's contribution, which is what the frontend uses for highlighting.

## Setup

Python 3.10 or newer.

```bash
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

A trained model is already in `ml/models/`. To retrain from the raw data:

```bash
python -m ml.preprocessing.run_preprocessing
python -m ml.training.train
python -m ml.evaluation.evaluate
```

The saved model was written with scikit-learn 1.9. If it fails to load on another version, run the three commands above.

## Run

```bash
uvicorn backend.main:app --reload
```

Docs are at http://127.0.0.1:8000/docs.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness check |
| GET | `/api/metrics` | Test metrics, confusion matrix, strongest spam and ham words |
| POST | `/api/predict` | Classify an email |

```json
POST /api/predict
{ "text": "Save big on meds online ...", "threshold": 0.5 }
```

```json
{
  "label": "spam",
  "spam_probability": 0.9893,
  "threshold": 0.5,
  "total_words": 68,
  "known_words": 65,
  "contributions": { "meds": 0.446, "remove": 0.454, "attached": -0.433 }
}
```

`contributions` is positive for words that push towards spam and negative for words that push away from it.
If none of the words are in the model's vocabulary, `spam_probability` is `null` and the label is `ham`.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest
```

## Limits worth knowing

The model only sees the 3,000 words in its vocabulary, and the non-spam emails come from
Enron business mail, so words like `enron`, `hpl` and `deal` count heavily towards "not spam".
It is accurate on mail like its training data and will be less reliable on modern phishing,
other languages, or very short messages.

## Layout

```
backend/            FastAPI app
ml/
  config/           paths and settings
  data/raw_data/    emails.csv
  preprocessing/    loading, cleaning, split, tokenizer
  training/         grid search and model export
  evaluation/       test metrics written to ml/models/metrics.json
  models/           spam_model.joblib, metrics.json
  utils/            config loader
tests/              API tests
```
