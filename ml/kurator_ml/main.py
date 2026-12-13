"""ML-сервис платформы «Куратор»."""

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from kurator_ml import __version__
from kurator_ml.backend_client import BackendError
from kurator_ml.backend_matching import StudentIncomplete, match_mentee, recommend_for_me
from kurator_ml.chatbot import Chatbot
from kurator_ml.moderation import Moderator
from kurator_ml.recommender import Recommender
from kurator_ml.complaints import Complaint, ComplaintRequest, Complaints, ComplaintStatusRequest
from kurator_ml.support import (
    HandoffRequest,
    KnowledgeStore,
    StatusRequest,
    SupportChat,
    SupportChats,
    TextRequest,
    curator_key_ok,
    is_staff,
    who,
)
from kurator_ml.schemas import (
    ChatbotRequest,
    ChatbotResponse,
    KnowledgeDocument,
    KnowledgeList,
    RecommendationRequest,
    RecommendationResponse,
    ReviewModerationRequest,
    ReviewModerationResponse,
)

# Ключ Mistral лежит в ml/.env, в git он не попадает
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

app = FastAPI(
    title="Куратор: ML-сервис",
    version=__version__,
    description="Подбор наставников, модерация отзывов и чат-бот по базе знаний.",
)

# С каких адресов сайту можно обращаться к сервису напрямую.
# Локальный сайт — с любого порта: Vite берёт 5174 и дальше, если 5173 занят
CORS_ORIGINS = [origin for origin in os.getenv("ML_CORS_ORIGINS", "").split(",") if origin]
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    # Любой порт localhost, включая поддомены вроде mentor.localhost для второй вкладки
    allow_origin_regex=r"http://(([\w-]+\.)?localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["GET", "POST", "PUT"],
    # Authorization — токен пользователя для подбора по данным бэкенда
    allow_headers=["Content-Type", "Authorization", "X-Curator-Key"],
)

recommender = Recommender()
chatbot = Chatbot()
moderator = Moderator()
knowledge_store = KnowledgeStore()
support_chats = SupportChats()
complaints = Complaints()


@app.get("/health", tags=["Служебное"])
def health() -> dict[str, str]:
    return {"status": "ok", "version": __version__}


@app.post("/recommendations", tags=["Подбор"])
def recommend(request: RecommendationRequest) -> RecommendationResponse:
    """Ранжированный список наставников с процентом совместимости и объяснением."""
    return recommender.recommend(request)


def _token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Нужен токен пользователя")
    return authorization[7:].strip()


def _from_backend(load):
    """Ошибки бэкенда и неполную анкету переводим в понятные ответы."""
    try:
        return load()
    except BackendError as error:
        raise HTTPException(error.status, str(error)) from error
    except StudentIncomplete as error:
        raise HTTPException(
            422, {"code": "student_incomplete", "message": "В анкете нет навыков или задач для подбора"}
        ) from error


@app.post("/recommendations/me", tags=["Подбор"])
def recommend_me(authorization: str | None = Header(None)) -> RecommendationResponse:
    """Совместимость вошедшего менти со всеми менторами. Анкеты сервис берёт из бэкенда по токену."""
    token = _token(authorization)
    return _from_backend(lambda: recommend_for_me(recommender, token))


@app.post("/recommendations/mentees/{mentee_id}", tags=["Подбор"])
def recommend_mentee(mentee_id: str, authorization: str | None = Header(None)) -> RecommendationResponse:
    """Совместимость вошедшего ментора с менти из заявки или пары."""
    token = _token(authorization)
    return _from_backend(lambda: match_mentee(recommender, token, mentee_id))


@app.post("/moderation/review", tags=["Модерация"])
def moderate_review(request: ReviewModerationRequest) -> ReviewModerationResponse:
    """Решение по отзыву: опубликовать, отправить на ручную проверку или отклонить."""
    return moderator.review(request)


@app.post("/chatbot/ask", tags=["Чат-бот"])
def ask_chatbot(request: ChatbotRequest) -> ChatbotResponse:
    """Ответ по базе знаний с источниками и уверенностью; если ответа нет — передаём куратору."""
    if request.knowledge is None:
        stored = knowledge_store.get()
        if stored is not None:
            request = request.model_copy(update={"knowledge": [KnowledgeDocument(**item) for item in stored]})
    return chatbot.ask(request)


# ---------- База знаний ----------


def _account(authorization: str | None) -> dict:
    return _from_backend(lambda: who(_token(authorization)))


def _staff(authorization: str | None, curator_key: str | None = None) -> dict:
    # Локальный показ без аккаунта куратора: ключ из ML_CURATOR_KEY
    if curator_key_ok(curator_key):
        return {"id": "local-curator", "roles": ["curator"]}
    account = _account(authorization)
    if not is_staff(account):
        raise HTTPException(403, "Только для кураторов и администраторов")
    return account


@app.get("/knowledge", tags=["База знаний"])
def get_knowledge() -> KnowledgeList:
    """Материалы из админки; items = null, пока их не сохраняли."""
    stored = knowledge_store.get()
    return KnowledgeList(items=None if stored is None else [KnowledgeDocument(**item) for item in stored])


@app.put("/knowledge", tags=["База знаний"])
def put_knowledge(request: KnowledgeList, authorization: str | None = Header(None), x_curator_key: str | None = Header(None)) -> KnowledgeList:
    """Сохранить всю базу целиком; только куратор или администратор."""
    _staff(authorization, x_curator_key)
    items = request.items or []
    knowledge_store.put([item.model_dump() for item in items])
    return KnowledgeList(items=items)


# ---------- Диалоги с куратором ----------


def _chat(chat: dict | None) -> SupportChat:
    if chat is None:
        raise HTTPException(404, "Диалог не найден")
    return SupportChat(**chat)


@app.get("/support/chats/me", tags=["Куратор"])
def my_support_chat(authorization: str | None = Header(None)) -> SupportChat | None:
    """Диалог пользователя с куратором; null, если вопросов не передавали."""
    chat = support_chats.of_user(_account(authorization)["id"])
    return None if chat is None else SupportChat(**chat)


@app.post("/support/chats/me/handoff", tags=["Куратор"])
def handoff(request: HandoffRequest, authorization: str | None = Header(None)) -> SupportChat:
    """Бот передал вопрос куратору вместе с репликами диалога."""
    return SupportChat(**support_chats.handoff(_account(authorization)["id"], request))


@app.post("/support/chats/me/messages", tags=["Куратор"])
def my_support_message(request: TextRequest, authorization: str | None = Header(None)) -> SupportChat:
    """Сообщение пользователя куратору, пока диалог не завершён."""
    return _chat(support_chats.user_message(_account(authorization)["id"], request.text))


@app.get("/support/chats", tags=["Куратор"])
def all_support_chats(authorization: str | None = Header(None), x_curator_key: str | None = Header(None)) -> list[SupportChat]:
    _staff(authorization, x_curator_key)
    return [SupportChat(**chat) for chat in support_chats.all()]


@app.post("/support/chats/{chat_id}/messages", tags=["Куратор"])
def curator_reply(chat_id: str, request: TextRequest, authorization: str | None = Header(None), x_curator_key: str | None = Header(None)) -> SupportChat:
    _staff(authorization, x_curator_key)
    return _chat(support_chats.reply(chat_id, request.text))


@app.post("/support/chats/{chat_id}/status", tags=["Куратор"])
def support_status(chat_id: str, request: StatusRequest, authorization: str | None = Header(None), x_curator_key: str | None = Header(None)) -> SupportChat:
    _staff(authorization, x_curator_key)
    return _chat(support_chats.set_status(chat_id, request.status))


# ---------- Жалобы ----------


@app.post("/complaints", tags=["Жалобы"])
def send_complaint(request: ComplaintRequest, authorization: str | None = Header(None)) -> Complaint:
    """Жалоба из чата; собеседник не узнает, кто её отправил."""
    account = _account(authorization)
    if request.target_id == account["id"]:
        raise HTTPException(400, "Нельзя пожаловаться на себя")
    return Complaint(**complaints.add(account["id"], request))


@app.get("/complaints", tags=["Жалобы"])
def all_complaints(authorization: str | None = Header(None), x_curator_key: str | None = Header(None)) -> list[Complaint]:
    _staff(authorization, x_curator_key)
    return [Complaint(**item) for item in complaints.all()]


@app.post("/complaints/{complaint_id}/status", tags=["Жалобы"])
def complaint_status(
    complaint_id: str,
    request: ComplaintStatusRequest,
    authorization: str | None = Header(None),
    x_curator_key: str | None = Header(None),
) -> Complaint:
    _staff(authorization, x_curator_key)
    item = complaints.set_status(complaint_id, request.status)
    if item is None:
        raise HTTPException(404, "Жалоба не найдена")
    return Complaint(**item)
