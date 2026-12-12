"""Запросы к бэкенду «Куратора» от имени пользователя: его токен пересылаем как есть."""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

DEFAULT_BACKEND_URL = "https://1e3r-thkp-aqjg.gw-1a.dockhost.net/api/v1"

# Бэкенд бывает медленным, ждём с запасом
TIMEOUT_S = 30
MAX_PAGES = 10


class BackendError(Exception):
    """Бэкенд ответил ошибкой или недоступен. status — что вернуть клиенту."""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


def backend_url() -> str:
    return os.getenv("BACKEND_URL", DEFAULT_BACKEND_URL).rstrip("/")


def get(path: str, token: str) -> Any:
    request = urllib.request.Request(
        backend_url() + path,
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        # 401 и 403 отдаём клиенту: ему нужно обновить токен; остальное — сбой бэкенда
        status = error.code if error.code in (401, 403, 404) else 502
        raise BackendError(status, f"Бэкенд ответил {error.code} на {path}") from error
    except (urllib.error.URLError, TimeoutError) as error:
        raise BackendError(502, f"Бэкенд не отвечает: {path}") from error


def list_mentors(token: str) -> list[dict[str, Any]]:
    """Все менторы из поиска; у поиска параметры с большой буквы, карточка лежит в поле mentor."""
    mentors: list[dict[str, Any]] = []
    cursor: str | None = None
    for _ in range(MAX_PAGES):
        query = {"Limit": 100} | ({"Cursor": cursor} if cursor else {})
        page = get("/mentors?" + urllib.parse.urlencode(query), token)
        mentors.extend(item["mentor"] for item in page["items"])
        cursor = page.get("nextCursor")
        if not cursor:
            break
    return mentors
