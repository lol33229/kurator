import pytest
from fastapi.testclient import TestClient

from kurator_ml import support
from kurator_ml.main import app

client = TestClient(app)
USER = {"Authorization": "Bearer user"}
CURATOR = {"Authorization": "Bearer curator"}
ACCOUNTS = {
    "user": {"id": "user-1", "email": "u@example.com", "roles": ["Mentee"]},
    "curator": {"id": "cur-1", "email": "c@example.com", "roles": ["Curator"]},
}


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    # Отдельная папка данных и подменённый /me для каждого теста
    monkeypatch.setenv("KURATOR_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(support, "get", lambda path, token: ACCOUNTS[token])
    support._me_cache.clear()


HANDOFF = {
    "name": "Дарья О.",
    "role": "Менти",
    "initials": "ДО",
    "color": "#27ae60",
    "messages": [{"from": "user", "text": "Как сменить наставника?"}, {"from": "bot", "text": "Не знаю"}],
}


def test_knowledge_is_null_until_saved():
    assert client.get("/knowledge").json() == {"items": None}


def test_only_staff_saves_knowledge():
    items = [{"id": "k1", "title": "Встречи", "questions": ["Как перенести встречу?"], "answer": "В разделе «События»."}]
    assert client.put("/knowledge", json={"items": items}, headers=USER).status_code == 403
    assert client.put("/knowledge", json={"items": items}).status_code == 401
    assert client.put("/knowledge", json={"items": items}, headers=CURATOR).status_code == 200
    saved = client.get("/knowledge").json()["items"]
    assert [item["id"] for item in saved] == ["k1"]


def test_bot_uses_saved_knowledge():
    items = [{"id": "k1", "title": "Пароль", "questions": ["Как сменить пароль?"], "answer": "В настройках по коду из письма."}]
    client.put("/knowledge", json={"items": items}, headers=CURATOR)
    reply = client.post("/chatbot/ask", json={"user_id": "u", "question": "Как сменить пароль?"}).json()
    assert any(source["document_id"] == "k1" for source in reply["sources"])


def test_handoff_reply_and_close():
    assert client.get("/support/chats/me", headers=USER).json() is None
    chat = client.post("/support/chats/me/handoff", json=HANDOFF, headers=USER).json()
    assert chat["status"] == "Ждёт оператора"
    assert [message["from"] for message in chat["messages"]] == ["user", "bot", "system"]

    # Пользователю нельзя читать чужие диалоги
    assert client.get("/support/chats", headers=USER).status_code == 403
    chats = client.get("/support/chats", headers=CURATOR).json()
    assert [item["id"] for item in chats] == [chat["id"]]

    replied = client.post(f"/support/chats/{chat['id']}/messages", json={"text": "Помогу"}, headers=CURATOR).json()
    assert replied["status"] == "В работе"
    mine = client.post("/support/chats/me/messages", json={"text": "Спасибо"}, headers=USER).json()
    assert mine["messages"][-1]["from"] == "user"

    closed = client.post(f"/support/chats/{chat['id']}/status", json={"status": "Завершён"}, headers=CURATOR).json()
    assert closed["messages"][-1]["text"] == "Куратор завершил диалог"
    # После завершения сообщение пользователя уже не принимается
    assert client.post("/support/chats/me/messages", json={"text": "Ещё"}, headers=USER).status_code == 404


def test_second_handoff_reopens_same_chat():
    first = client.post("/support/chats/me/handoff", json=HANDOFF, headers=USER).json()
    client.post(f"/support/chats/{first['id']}/status", json={"status": "Завершён"}, headers=CURATOR)
    second = client.post("/support/chats/me/handoff", json=HANDOFF, headers=USER).json()
    assert second["id"] == first["id"]
    assert second["status"] == "Ждёт оператора"


def test_curator_key_opens_queue(monkeypatch):
    client.post("/support/chats/me/handoff", json=HANDOFF, headers=USER)
    # Без настроенного ключа заголовок ничего не даёт
    assert client.get("/support/chats", headers={"X-Curator-Key": "secret"}).status_code == 401
    monkeypatch.setenv("ML_CURATOR_KEY", "secret")
    assert client.get("/support/chats", headers={"X-Curator-Key": "wrong"}).status_code == 401
    chats = client.get("/support/chats", headers={"X-Curator-Key": "secret"}).json()
    assert len(chats) == 1
    reply = client.post(f"/support/chats/{chats[0]['id']}/messages", json={"text": "Помогу"}, headers={"X-Curator-Key": "secret"})
    assert reply.status_code == 200


COMPLAINT = {
    "target_id": "mentor-9",
    "target_name": "Илья Власов",
    "target_role": "Ментор",
    "from_name": "Дарья О.",
    "from_role": "Менти",
    "reason": "Грубость",
    "comment": "Отвечает резко",
}


def test_complaint_flow():
    sent = client.post("/complaints", json=COMPLAINT, headers=USER)
    assert sent.status_code == 200
    assert sent.json()["number"] == 1 and sent.json()["from_id"] == "user-1"
    # Список видит только куратор
    assert client.get("/complaints", headers=USER).status_code == 403
    listed = client.get("/complaints", headers=CURATOR).json()
    assert [item["status"] for item in listed] == ["Новая"]
    done = client.post(f"/complaints/{listed[0]['id']}/status", json={"status": "Решена"}, headers=CURATOR)
    assert done.json()["status"] == "Решена"
    second = client.post("/complaints", json=COMPLAINT, headers=USER).json()
    assert second["number"] == 2


def test_cannot_complain_about_self():
    own = COMPLAINT | {"target_id": "user-1"}
    assert client.post("/complaints", json=own, headers=USER).status_code == 400
