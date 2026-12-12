import pytest
from fastapi.testclient import TestClient

from kurator_ml import backend_client
from kurator_ml.backend_client import BackendError
from kurator_ml.backend_profiles import mentor_from_card, student_from_card, student_from_profile
from kurator_ml.main import app

client = TestClient(app)
AUTH = {"Authorization": "Bearer token-1"}


def lookup(name):
    return {"id": f"id-{name}", "name": name}


MENTEE_PROFILE = {
    "userId": "mentee-1",
    "personal": {"firstName": "Дарья", "lastName": "Орлова", "city": lookup("Москва"), "language": lookup("Русский")},
    "ownedSkills": [{"skill": lookup("C#"), "level": lookup("Базовый")}],
    "skills": [lookup("PostgreSQL"), lookup(".NET")],
    "tasks": [lookup("Разобрать свой проект")],
    "format": lookup("Онлайн"),
    "weeklyAvailability": lookup("3–5 часов в неделю"),
    "budgetFrom": None,
    "budgetTo": "2500.00",
    "goals": [{"text": "Разобрать архитектуру API на .NET", "deadline": lookup("3 месяца"), "directions": []}],
}


def mentor(user_id, skills, price="2000.00"):
    return {
        "userId": user_id,
        "firstName": "Илья",
        "lastName": "Власов",
        "city": lookup("Москва"),
        "language": lookup("Русский"),
        "position": lookup("Backend-разработчик"),
        "experience": lookup("5–10 лет"),
        "skills": [{"skill": lookup(name), "level": lookup("Эксперт")} for name in skills],
        "directions": [lookup("Код-ревью и архитектура")],
        "format": lookup("Онлайн"),
        "availability": lookup("3–5 часов в неделю"),
        "pricingModel": lookup("За час"),
        "price": price,
        "hasFreeTrial": False,
        "rating": None,
        "reviewCount": 0,
        "completedMentorshipCount": 0,
    }


ILYA = mentor("mentor-1", ["C#", "PostgreSQL", ".NET"])
# Навыков Павла подбор не знает — в выдачу он не попадёт
PAVEL = mentor("mentor-2", ["Docker", "Kubernetes"])


@pytest.fixture
def backend(monkeypatch):
    """Подставной бэкенд: ответы по путям и запись, с каким токеном спрашивали."""
    calls = []
    responses = {
        "/me/mentee-profile": MENTEE_PROFILE,
        "/me/mentor-profile": {"userId": "mentor-1"},
        "/mentors/mentor-1": ILYA,
        "/mentees/mentee-1": {"visibility": "limited", **{k: v for k, v in MENTEE_PROFILE.items() if k != "personal"}, "firstName": "Дарья", "city": lookup("Москва"), "language": lookup("Русский"), "availability": lookup("3–5 часов в неделю")},
    }

    def get(path, token):
        calls.append((path, token))
        if path not in responses:
            raise BackendError(404, path)
        return responses[path]

    monkeypatch.setattr(backend_client, "get", get)
    monkeypatch.setattr(backend_client, "list_mentors", lambda token: [ILYA, PAVEL])
    return responses, calls


def test_student_from_backend_profile():
    student = student_from_profile(MENTEE_PROFILE)
    assert student.skills == ["SQL", "C#"]
    assert student.tasks == ["Разобраться в рабочем проекте"]
    assert (student.level, student.deadline, student.budget_to) == ("basic", "3m", 2500)


def test_profile_without_known_skills_is_skipped():
    assert student_from_card({**MENTEE_PROFILE, "skills": [lookup("Вязание")]}) is None
    assert mentor_from_card(PAVEL) is None


def test_unknown_catalog_values_fall_back_to_defaults():
    profile = mentor_from_card({**ILYA, "language": lookup("Итальянский"), "format": None, "experience": lookup("Более 10 лет")})
    assert (profile.language, profile.format, profile.experience) == ("ru", "online", "10+")


def test_recommendations_for_me(backend):
    response = client.post("/recommendations/me", headers=AUTH)
    assert response.status_code == 200
    items = response.json()["recommendations"]
    assert [item["mentor_id"] for item in items] == ["mentor-1"]
    assert items[0]["score"] > 0
    # Токен пользователя дошёл до бэкенда
    assert ("/me/mentee-profile", "token-1") in backend[1]


def test_match_with_mentee(backend):
    response = client.post("/recommendations/mentees/mentee-1", headers=AUTH)
    assert response.status_code == 200
    assert [item["mentor_id"] for item in response.json()["recommendations"]] == ["mentor-1"]


def test_token_is_required():
    assert client.post("/recommendations/me").status_code == 401


def test_backend_errors_are_passed_on(backend):
    assert client.post("/recommendations/mentees/unknown", headers=AUTH).status_code == 404


def test_incomplete_student(backend):
    backend[0]["/me/mentee-profile"] = {**MENTEE_PROFILE, "tasks": []}
    response = client.post("/recommendations/me", headers=AUTH)
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "student_incomplete"


def test_site_may_send_token():
    headers = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization"}
    assert client.options("/recommendations/me", headers=headers).status_code == 200
