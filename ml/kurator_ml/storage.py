"""Небольшое хранилище в JSON-файлах: база знаний и диалоги с куратором.

У бэкенда для этого пока нет таблиц, поэтому данные лежат рядом с сервисом.
Папку задаёт KURATOR_DATA_DIR, по умолчанию ml/data.
"""

import json
import os
import threading
from pathlib import Path
from typing import Any

DEFAULT_DIR = Path(__file__).resolve().parents[1] / "data"


class JsonStore:
    """Один JSON-файл; запись атомарная, доступ из потоков FastAPI под замком."""

    def __init__(self, name: str, directory: Path | None = None) -> None:
        self.directory = directory
        self.name = name
        self.lock = threading.Lock()

    @property
    def path(self) -> Path:
        directory = self.directory or Path(os.getenv("KURATOR_DATA_DIR", DEFAULT_DIR))
        return directory / f"{self.name}.json"

    def read(self, default: Any) -> Any:
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            return default

    def write(self, value: Any) -> None:
        path = self.path
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(value, ensure_ascii=False, indent=1), encoding="utf-8")
        temp.replace(path)
