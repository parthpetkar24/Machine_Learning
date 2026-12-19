import pytest
from fastapi.testclient import TestClient

from backend.main import app

SPAM = (
    "Save big on meds online! Order today, no prescription needed, lowest price guaranteed. "
    "Visit http://cheap-meds.example now. To remove yourself from our list reply remove."
)
HAM = (
    "Hi all, attached is the agenda for Thursday's planning meeting. Please review the numbers "
    "and send me any questions by Wednesday. Thanks, Sarah"
)


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_metrics(client):
    data = client.get("/api/metrics").json()
    assert data["accuracy"] > 0.95
    assert len(data["spam_words"]) and len(data["ham_words"])


def test_spam_is_flagged(client):
    data = client.post("/api/predict", json={"text": SPAM}).json()
    assert data["label"] == "spam"
    assert data["spam_probability"] > 0.5


def test_ham_passes(client):
    data = client.post("/api/predict", json={"text": HAM}).json()
    assert data["label"] == "ham"
    assert data["spam_probability"] < 0.5


def test_threshold_changes_verdict(client):
    strict = client.post("/api/predict", json={"text": SPAM, "threshold": 0.999}).json()
    assert strict["label"] == "ham"


def test_unknown_words_give_no_probability(client):
    data = client.post("/api/predict", json={"text": "qwxz plmk"}).json()
    assert data["known_words"] == 0
    assert data["spam_probability"] is None


@pytest.mark.parametrize("body", [{"text": ""}, {"text": "hello", "threshold": 1.5}, {}])
def test_bad_input_is_rejected(client, body):
    assert client.post("/api/predict", json=body).status_code == 422
