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
from kurator_ml.schemas import (
    ChatbotRequest,
    ChatbotResponse,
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
    allow_methods=["GET", "POST"],
    # Authorization — токен пользователя для подбора по данным бэкенда
    allow_headers=["Content-Type", "Authorization"],
)

recommender = Recommender()
chatbot = Chatbot()
moderator = Moderator()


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
    return chatbot.ask(request)
