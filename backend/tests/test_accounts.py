"""Account end-to-end tests using FastAPI and an isolated SQLite directory."""
from datetime import timedelta
from collections import defaultdict
from urllib.parse import urlsplit

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, update
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from backend.api import account_routes
from backend.core import account_boundary
from backend.database import db
from backend.database.account_data import _engines
from backend.database.accounts import resets, sessions
from backend.main import app

ORIGIN = "http://127.0.0.1:3000"
PASSWORD = "testing-password-only"

@pytest.fixture
def clients(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    factory = sessionmaker(bind=engine)
    for module in (db, account_routes, account_boundary):
        monkeypatch.setattr(module, "AccountDirectorySession", factory)
    monkeypatch.setattr(db, "engine", engine)
    monkeypatch.setattr(account_routes.settings, "data_dir", tmp_path)
    monkeypatch.setattr(account_routes.limiter, "_hits", defaultdict(list))
    with TestClient(app, headers={"Origin": ORIGIN}) as first:
        with TestClient(app, headers={"Origin": ORIGIN}) as second:
            yield first, second, tmp_path, factory
    for user_engine in _engines.values():
        user_engine.dispose()
    _engines.clear()
    engine.dispose()

def latest_token(directory):
    path = max(directory.glob("dev-mail/*.eml"), key=lambda file: file.stat().st_mtime_ns)
    # EmailMessage may encode long lines using quoted printable.
    from email import policy
    from email.parser import BytesParser
    message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
    return urlsplit(message.get_content().strip()).fragment.removeprefix("token=")

def register(client, directory, email):
    body = {"email": email, "full_name": "Anil Kumar", "password": PASSWORD, "accept_terms": True}
    assert client.post("/api/v1/auth/register", json=body).status_code == 202
    assert client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD}).status_code == 401
    token = latest_token(directory)
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 200
    assert client.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 400
    return body

def test_account_flow_and_interview_isolation(clients):
    first, second, directory, factory = clients
    assert first.get("/api/dashboard").status_code == 401
    with pytest.raises(WebSocketDisconnect):
        with first.websocket_connect("/ws/voice"):
            pass
    body = register(first, directory, "anil@example.com")
    assert first.post("/api/v1/auth/register", json=body).status_code == 202
    assert len(list(directory.glob("dev-mail/*.eml"))) == 1
    assert first.post("/api/v1/auth/logout").status_code == 200
    assert first.post("/api/v1/auth/login", json={"email": body["email"], "password": "wrong"}).status_code == 401
    response = first.post("/api/v1/auth/login", json={**body, "remember": True})
    assert response.status_code == 200 and "Max-Age=2592000" in response.headers["set-cookie"]
    assert "HttpOnly" in response.headers["set-cookie"]
    assert first.get("/api/v1/auth/me").json()["full_name"] == "Anil Kumar"
    assert first.patch("/api/v1/users/profile", json={"full_name": "Anil K"}, headers={"Origin": "https://example.org"}).status_code == 403

    interview = first.post("/api/v1/interviews", json={
        "candidate_name": "Anil", "target_role": "Frontend Developer", "duration_minutes": 30,
    })
    assert interview.status_code == 200, interview.text
    iid = interview.json()["id"]
    register(second, directory, "second@example.com")
    assert second.get(f"/api/v1/interviews/{iid}").status_code == 404
    with second.websocket_connect(f"/ws/interviews/{iid}") as ws:
        assert ws.receive_json()["type"] == "error"
    with first.websocket_connect(f"/ws/interviews/{iid}") as ws:
        assert ws.receive_json()["type"] == "ready"

    assert first.post("/api/v1/auth/forgot-password", json={"email": body["email"]}).status_code == 200
    expired = latest_token(directory)
    with factory() as conn:
        conn.execute(update(resets).values(expires_at=account_routes.now() - timedelta(seconds=1)))
        conn.commit()
    assert first.post("/api/v1/auth/reset-password", json={"token": expired, "password": PASSWORD}).status_code == 400
    first.post("/api/v1/auth/forgot-password", json={"email": body["email"]})
    token = latest_token(directory)
    reset = {"token": token, "password": "different-test-password"}
    assert first.post("/api/v1/auth/reset-password", json=reset).status_code == 200
    assert first.post("/api/v1/auth/reset-password", json=reset).status_code == 400
    assert first.get("/api/v1/auth/me").status_code == 401
    assert first.post("/api/v1/auth/login", json={"email": body["email"], "password": reset["password"]}).status_code == 200
    with factory() as conn:
        conn.execute(update(sessions).values(expires_at=account_routes.now() - timedelta(seconds=1)))
        conn.commit()
    assert first.get("/api/v1/auth/me").status_code == 401

