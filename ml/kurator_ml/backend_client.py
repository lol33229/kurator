"""Запросы к бэкенду «Куратора» от имени пользователя: его токен пересылаем как есть."""

import http.client
import json
import os
import threading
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


# Соединение на поток: новое HTTPS-соединение до бэкенда стоит секунды
_local = threading.local()


def _connection(host: str) -> http.client.HTTPSConnection:
    conn = getattr(_local, "conn", None)
    if conn is None or getattr(_local, "host", None) != host:
        conn = http.client.HTTPSConnection(host, timeout=TIMEOUT_S)
        _local.conn, _local.host = conn, host
    return conn


def _drop_connection() -> None:
    conn = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
    _local.conn = None


def _fetch(url: str, token: str) -> tuple[int, bytes]:
    """GET с переиспользованием соединения; упавшее соединение один раз открываем заново."""
    parts = urllib.parse.urlsplit(url)
    target = parts.path + (f"?{parts.query}" if parts.query else "")
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    for attempt in range(2):
        conn = _connection(parts.netloc)
        try:
            conn.request("GET", target, headers=headers)
            response = conn.getresponse()
            return response.status, response.read()
        except (http.client.HTTPException, ConnectionError, OSError):
            _drop_connection()
            if attempt == 1:
                raise
    raise AssertionError("unreachable")


def get(path: str, token: str) -> Any:
    url = backend_url() + path
    if not url.startswith("https://"):
        return _get_plain(url, token)
    try:
        status, body = _fetch(url, token)
    except (TimeoutError, OSError, http.client.HTTPException) as error:
        raise BackendError(502, f"Бэкенд не отвечает: {path}") from error
    if status >= 400:
        # 401 и 403 отдаём клиенту: ему нужно обновить токен; остальное — сбой бэкенда
        raise BackendError(status if status in (401, 403, 404) else 502, f"Бэкенд ответил {status} на {path}")
    return json.loads(body or b"null")


def _get_plain(url: str, token: str) -> Any:
    """Обычный HTTP (локальный бэкенд) — без пула соединений."""
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        status = error.code if error.code in (401, 403, 404) else 502
        raise BackendError(status, f"Бэкенд ответил {error.code} на {url}") from error
    except (urllib.error.URLError, TimeoutError) as error:
        raise BackendError(502, f"Бэкенд не отвечает: {url}") from error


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
