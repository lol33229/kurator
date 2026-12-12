"""Подбор по данным бэкенда: анкеты берём сами, сайту отдаём только результат."""

from concurrent.futures import ThreadPoolExecutor

from kurator_ml import backend_client
from kurator_ml.backend_profiles import mentor_from_card, student_from_card, student_from_profile
from kurator_ml.recommender import MODEL_VERSION, Recommender
from kurator_ml.schemas import RecommendationRequest, RecommendationResponse, StudentProfile


class StudentIncomplete(Exception):
    """В анкете менти нет навыков или задач, которые знает подбор."""


def _rank(recommender: Recommender, student: StudentProfile, mentors: list, limit: int) -> RecommendationResponse:
    profiles = [profile for profile in (mentor_from_card(mentor) for mentor in mentors) if profile]
    if not profiles:
        return RecommendationResponse(student_id=student.id, recommendations=[], model_version=MODEL_VERSION)
    # Порог 0: процент нужен для всех карточек, отсеивают фильтры на странице
    request = RecommendationRequest(student=student, mentors=profiles, min_score=0, limit=limit)
    return recommender.recommend(request)


def recommend_for_me(recommender: Recommender, token: str) -> RecommendationResponse:
    """Совместимость вошедшего менти со всеми менторами."""
    with ThreadPoolExecutor(max_workers=2) as pool:
        profile = pool.submit(backend_client.get, "/me/mentee-profile", token)
        mentors = pool.submit(backend_client.list_mentors, token)
        student = student_from_profile(profile.result())
        cards = mentors.result()
    if student is None:
        raise StudentIncomplete
    return _rank(recommender, student, cards, limit=100)


def match_mentee(recommender: Recommender, token: str, mentee_id: str) -> RecommendationResponse:
    """Совместимость вошедшего ментора с одним менти (заявка, свой менти)."""
    with ThreadPoolExecutor(max_workers=2) as pool:
        me = pool.submit(backend_client.get, "/me/mentor-profile", token)
        card = pool.submit(backend_client.get, f"/mentees/{mentee_id}", token)
        # В своей анкете у ментора только id справочников, названия есть в публичной карточке
        mentor = backend_client.get(f"/mentors/{me.result()['userId']}", token)
        student = student_from_card(card.result())
    if student is None:
        raise StudentIncomplete
    return _rank(recommender, student, [mentor], limit=1)
