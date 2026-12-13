"""Жалобы пользователей: отправляют из чата, рассматривает куратор."""

import uuid
from datetime import UTC, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from kurator_ml.storage import JsonStore

ComplaintStatus = Literal["Новая", "На рассмотрении", "Решена"]
Role = Literal["Ментор", "Менти"]


class ComplaintRequest(BaseModel):
    target_id: str = Field(min_length=1, max_length=100)
    target_name: str = Field(min_length=1, max_length=200)
    target_role: Role
    from_name: str = Field(min_length=1, max_length=200)
    from_role: Role
    reason: str = Field(min_length=1, max_length=200)
    comment: str = Field("", max_length=4000)


class Complaint(BaseModel):
    id: str
    number: int
    target_id: str
    target_name: str
    target_role: Role
    from_id: str
    from_name: str
    from_role: Role
    reason: str
    comment: str
    status: ComplaintStatus
    created_at: str


class ComplaintStatusRequest(BaseModel):
    status: ComplaintStatus


class Complaints:
    def __init__(self, store: JsonStore | None = None) -> None:
        self.store = store or JsonStore("complaints")

    def all(self) -> list[dict[str, Any]]:
        """Все жалобы, новые сверху."""
        return sorted(self.store.read([]), key=lambda item: item["number"], reverse=True)

    def add(self, from_id: str, request: ComplaintRequest) -> dict[str, Any]:
        with self.store.lock:
            items = self.store.read([])
            complaint = request.model_dump() | {
                "id": str(uuid.uuid4()),
                "number": max((item["number"] for item in items), default=0) + 1,
                "from_id": from_id,
                "status": "Новая",
                "created_at": datetime.now(UTC).isoformat(),
            }
            items.append(complaint)
            self.store.write(items)
            return complaint

    def set_status(self, complaint_id: str, status: ComplaintStatus) -> dict[str, Any] | None:
        with self.store.lock:
            items = self.store.read([])
            for item in items:
                if item["id"] == complaint_id:
                    item["status"] = status
                    self.store.write(items)
                    return item
        return None
