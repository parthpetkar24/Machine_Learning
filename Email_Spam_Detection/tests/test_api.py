from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.main import app, email_sessions

SPAM = (
    "Save big on meds online! Order today, no prescription needed, lowest price guaranteed. "
    "Visit http://cheap-meds.example now. To remove yourself from our list reply remove."
)
HAM = (
    "Hi all, attached is the agenda for Thursday's planning meeting. Please review the numbers "
    "and send me any questions by Wednesday. Thanks, Sarah"
)

RAW_SPAM_EML = (
    "From: deals@cheap-meds.example\r\n"
    "To: user@company.example\r\n"
    "Subject: Save big on meds online\r\n"
    "Date: Fri, 25 Dec 2026 10:00:00 +0000\r\n"
    "MIME-Version: 1.0\r\n"
    "Content-Type: text/plain; charset=utf-8\r\n\r\n"
    + SPAM
)

RAW_HTML_HAM_EML = (
    "From: sarah@company.example\r\n"
    "To: team@company.example\r\n"
    "Subject: Thursday planning meeting\r\n"
    "MIME-Version: 1.0\r\n"
    "Content-Type: text/html; charset=utf-8\r\n\r\n"
    "<html><head><style>body{color:#000}</style></head><body><p>" + HAM + "</p></body></html>"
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


def test_diagnostics(client):
    data = client.get("/api/diagnostics").json()
    assert data["available"] is True
    assert "validation_curve" in data and len(data["validation_curve"]) >= 5
    assert "learning_curve" in data and len(data["learning_curve"]) >= 5
    assert data["verdict"] in {"well_fitted", "mild_overfitting", "overfitting", "underfitting"}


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


def test_email_providers(client):
    data = client.get("/api/email/providers").json()
    ids = [p["id"] for p in data["providers"]]
    assert "gmail" in ids and "outlook" in ids and "custom" in ids


def test_classify_raw_eml_spam_and_html_ham(client):
    spam_res = client.post("/api/email/classify-eml", json={"raw": RAW_SPAM_EML}).json()
    assert spam_res["label"] == "spam"
    assert spam_res["sender"] == "deals@cheap-meds.example"
    assert spam_res["subject"] == "Save big on meds online"

    ham_res = client.post("/api/email/classify-eml", json={"raw": RAW_HTML_HAM_EML}).json()
    assert ham_res["label"] == "ham"
    assert "color:#000" not in ham_res["body"]
    assert "agenda" in ham_res["body"].lower()


def test_email_scan_requires_session(client):
    resp = client.post("/api/email/scan", json={"folder": "INBOX", "limit": 5})
    assert resp.status_code == 401


def test_email_connect_scan_disconnect_flow(client):
    fake_messages = [
        {
            "uid": "101",
            "message_id": "<1@example>",
            "subject": "Save big on meds online",
            "sender": "deals@cheap-meds.example",
            "recipient": "me@example.com",
            "date": "Fri, 25 Dec 2026 10:00:00 +0000",
            "body": SPAM,
            "preview": SPAM[:120],
            "attachments": [],
            "combined_text": f"Subject: Save big on meds online\n\n{SPAM}",
        },
        {
            "uid": "102",
            "message_id": "<2@example>",
            "subject": "Thursday planning meeting",
            "sender": "sarah@company.example",
            "recipient": "me@example.com",
            "date": "Fri, 25 Dec 2026 09:00:00 +0000",
            "body": HAM,
            "preview": HAM[:120],
            "attachments": ["agenda.pdf"],
            "combined_text": f"Subject: Thursday planning meeting\n\n{HAM}",
        },
    ]

    with (
        patch("backend.main.list_folders_and_verify", return_value=["INBOX", "Spam", "Sent"]),
        patch("backend.main.fetch_folder_messages", return_value=(fake_messages, 42)),
    ):
        conn = client.post(
            "/api/email/connect",
            json={
                "host": "imap.example.com",
                "port": 993,
                "use_ssl": True,
                "username": "me@example.com",
                "password": "app-password-secret",
            },
        )
        assert conn.status_code == 200
        payload = conn.json()
        assert "password" not in payload
        sid = payload["session_id"]
        assert payload["folders"] == ["INBOX", "Spam", "Sent"]

        status = client.get("/api/email/session", headers={"X-Session-Id": sid}).json()
        assert status["connected"] is True
        assert status["email"] == "me@example.com"

        scan = client.post(
            "/api/email/scan",
            headers={"X-Session-Id": sid},
            json={"folder": "INBOX", "limit": 10, "threshold": 0.5},
        )
        assert scan.status_code == 200
        scan_data = scan.json()
        assert scan_data["total_in_folder"] == 42
        assert scan_data["scanned"] == 2
        assert scan_data["summary"] == {"spam": 1, "ham": 1, "unknown": 0}
        assert scan_data["messages"][0]["label"] == "spam"
        assert scan_data["messages"][1]["label"] == "ham"

        disc = client.post("/api/email/disconnect", headers={"X-Session-Id": sid})
        assert disc.status_code == 200
        assert email_sessions.get(sid) is None
        assert client.get("/api/email/session", headers={"X-Session-Id": sid}).json()["connected"] is False
