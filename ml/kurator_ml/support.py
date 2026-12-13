"""Диалоги с куратором: бот передал вопрос, куратор отвечает из админки."""

import hmac
import os
import time
import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from kurator_ml.backend_client import get
from kurator_ml.storage import JsonStore

ChatStatus = Literal["Ждёт оператора", "В работе", "Завершён"]
CHAT_STATUSES: tuple[ChatStatus, ...] = ("Ждёт оператора", "В работе", "Завершён")


class SupportMessage(BaseModel):
    id: str
    sender: Literal["user", "bot", "curator", "system"] = Field(alias="from")
    text: str
    at: str

    model_config = {"populate_by_name": True}


class SupportChat(BaseModel):
    id: str
    user_id: str
    name: str
    role: Literal["Ментор", "Менти"]
    initials: str
    color: str
    status: ChatStatus
    messages: list[SupportMessage]
    updated_at: str


class HandoffMessage(BaseModel):
    sender: Literal["user", "bot"] = Field(alias="from")
    text: str = Field(min_length=1, max_length=4000)

    model_config = {"populate_by_name": True}


class HandoffRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    role: Literal["Ментор", "Менти"]
    initials: str = Field(max_length=4)
    color: str = Field(max_length=20)
    messages: list[HandoffMessage] = Field(max_length=100)


class TextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class StatusRequest(BaseModel):
    status: ChatStatus


# ---------- Кто спрашивает ----------

# /me у бэкенда медленный — помним ответ минуту
_ME_TTL_S = 60
_me_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def who(token: str) -> dict[str, Any]:
    """Аккаунт по токену: id и роли."""
    hit = _me_cache.get(token)
    if hit and time.monotonic() - hit[0] < _ME_TTL_S:
        return hit[1]
    account = get("/me", token)
    _me_cache[token] = (time.monotonic(), account)
    return account


def curator_key_ok(key: str | None) -> bool:
    """Ключ куратора для локального показа; на сервере ML_CURATOR_KEY не задают."""
    expected = os.getenv("ML_CURATOR_KEY", "").strip()
    return bool(expected and key) and hmac.compare_digest(expected, key.strip())


def is_staff(account: dict[str, Any]) -> bool:
    roles = [str(role).lower() for role in account.get("roles", [])]
    return any("admin" in role or "curator" in role for role in roles)


# ---------- Хранение ----------


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _message(sender: str, text: str) -> dict[str, Any]:
    return {"id": str(uuid.uuid4()), "from": sender, "text": text, "at": _now()}


class SupportChats:
    def __init__(self, store: JsonStore | None = None) -> None:
        self.store = store or JsonStore("support_chats")

    def _load(self) -> list[dict[str, Any]]:
        return self.store.read([])

    def all(self) -> list[dict[str, Any]]:
        """Все диалоги, свежие сверху."""
        return sorted(self._load(), key=lambda chat: chat["updated_at"], reverse=True)

    def of_user(self, user_id: str) -> dict[str, Any] | None:
        return next((chat for chat in self._load() if chat["user_id"] == user_id), None)

    def _change(self, match, change) -> dict[str, Any] | None:
        """Меняем один диалог под замком; None — такого нет."""
        with self.store.lock:
            chats = self._load()
            for index, chat in enumerate(chats):
                if match(chat):
                    chats[index] = change(chat)
                    chats[index]["updated_at"] = _now()
                    self.store.write(chats)
                    return chats[index]
        return None

    def handoff(self, user_id: str, request: HandoffRequest) -> dict[str, Any]:
        """Бот передал вопрос: добавляем реплики и ставим диалог в очередь."""
        added = [_message(item.sender, item.text) for item in request.messages]
        added.append(_message("system", "Бот передал диалог куратору"))
        profile = {"name": request.name, "role": request.role, "initials": request.initials, "color": request.color}
        with self.store.lock:
            chats = self._load()
            chat = next((item for item in chats if item["user_id"] == user_id), None)
            if chat is None:
                chat = {"id": str(uuid.uuid4()), "user_id": user_id, "messages": []}
                chats.append(chat)
            chat.update(profile)
            chat["status"] = "Ждёт оператора"
            chat["messages"] = chat["messages"] + added
            chat["updated_at"] = _now()
            self.store.write(chats)
            return chat

    def user_message(self, user_id: str, text: str) -> dict[str, Any] | None:
        def add(chat):
            chat["messages"].append(_message("user", text))
            return chat

        return self._change(lambda chat: chat["user_id"] == user_id and chat["status"] != "Завершён", add)

    def reply(self, chat_id: str, text: str) -> dict[str, Any] | None:
        """Ответ куратора: диалог переходит в работу."""

        def add(chat):
            chat["messages"].append(_message("curator", text))
            chat["status"] = "В работе"
            return chat

        return self._change(lambda chat: chat["id"] == chat_id, add)

    def set_status(self, chat_id: str, status: ChatStatus) -> dict[str, Any] | None:
        def apply(chat):
            if status == "Завершён" and chat["status"] != "Завершён":
                chat["messages"].append(_message("system", "Куратор завершил диалог"))
            chat["status"] = status
            return chat

        return self._change(lambda chat: chat["id"] == chat_id, apply)


# ---------- База знаний ----------


class KnowledgeStore:
    """Материалы из админки; None — ещё не сохраняли, бот берёт встроенные."""

    def __init__(self, store: JsonStore | None = None) -> None:
        self.store = store or JsonStore("knowledge")

    def get(self) -> list[dict[str, Any]] | None:
        return self.store.read(None)

    def put(self, items: list[dict[str, Any]]) -> None:
        with self.store.lock:
            self.store.write(items)
