"""Анкеты из бэкенда в термины подбора.

Справочники бэкенда называются иначе, чем значения ML-сервиса (options.py),
поэтому переводим по таблицам. Чего подбор не знает, пропускаем или берём значение по умолчанию.
"""

import re
from typing import Any

from kurator_ml.options import (
    Availability,
    Deadline,
    Direction,
    Experience,
    Format,
    Language,
    Position,
    Skill,
    Task,
)
from kurator_ml.schemas import MentorProfile, StudentProfile

# Навыки бэкенда → навыки подбора
SKILLS: dict[str, Skill] = {
    "Интерфейсы": Skill.INTERFACES,
    "UI-дизайн": Skill.INTERFACES,
    "UX-исследования": Skill.INTERFACES,
    "Графический дизайн": Skill.GRAPHIC_DESIGN,
    "Figma": Skill.GRAPHIC_DESIGN,
    "C#": Skill.CSHARP,
    ".NET": Skill.CSHARP,
    "Python": Skill.PYTHON,
    "JavaScript": Skill.JAVASCRIPT,
    "TypeScript": Skill.JAVASCRIPT,
    "HTML и CSS": Skill.JAVASCRIPT,
    "Node.js": Skill.JAVASCRIPT,
    "Angular": Skill.JAVASCRIPT,
    "Vue": Skill.JAVASCRIPT,
    "React": Skill.REACT,
    "SQL": Skill.SQL,
    "PostgreSQL": Skill.SQL,
    "Аналитика данных": Skill.DATA_ANALYTICS,
    "Анализ данных": Skill.DATA_ANALYTICS,
    "Машинное обучение": Skill.MACHINE_LEARNING,
    "Управление проектами": Skill.PROJECT_MANAGEMENT,
    "Agile и Scrum": Skill.PROJECT_MANAGEMENT,
    "Управление продуктом": Skill.PROJECT_MANAGEMENT,
    "Управление командой": Skill.PROJECT_MANAGEMENT,
    "Маркетинг": Skill.MARKETING,
}

TASKS: dict[str, Task] = {
    "Освоить новую профессию": Task.NEW_PROFESSION,
    "Сменить профессию": Task.NEW_PROFESSION,
    "Подготовиться к собеседованию": Task.INTERVIEW,
    "Разобраться в рабочем проекте": Task.WORK_PROJECT,
    "Разобрать свой проект": Task.WORK_PROJECT,
    "Построить карьерный план": Task.CAREER_PLAN,
    "Составить план развития": Task.CAREER_PLAN,
    "Получить повышение": Task.CAREER_PLAN,
    "Прокачать навыки": Task.LEVEL_UP,
    "Освоить новый навык": Task.LEVEL_UP,
    "Получить обратную связь по работам": Task.FEEDBACK,
    "Подготовить резюме и портфолио": Task.FEEDBACK,
}

DIRECTIONS: dict[str, Direction] = {
    "Подготовка к собеседованиям": Direction.INTERVIEW,
    "Смена профессии": Direction.PROFESSION,
    "Hard skills": Direction.PROFESSION,
    "Код-ревью и архитектура": Direction.REVIEW,
    "Запуск своего проекта": Direction.PROJECT,
    "Управление командой": Direction.CAREER,
    "Карьерный рост": Direction.CAREER,
    "Soft skills": Direction.SOFT_SKILLS,
}

LANGUAGES = {
    "Русский": Language.RU,
    "Английский": Language.EN,
    "Немецкий": Language.DE,
    "Французский": Language.FR,
    "Испанский": Language.ES,
    "Китайский": Language.ZH,
}

FORMATS = {"Онлайн": Format.ONLINE, "Офлайн": Format.OFFLINE, "Смешанный": Format.MIXED}

AVAILABILITY = {
    "1–2 часа в неделю": Availability.H_1_2,
    "3–5 часов в неделю": Availability.H_3_5,
    "6–10 часов в неделю": Availability.H_6_10,
    "Более 10 часов в неделю": Availability.H_10_PLUS,
}

DEADLINES = {
    "1 месяц": Deadline.M1,
    "3 месяца": Deadline.M3,
    "6 месяцев": Deadline.M6,
    "1 год": Deadline.M6_PLUS,
    "Без срока": Deadline.M6_PLUS,
}


def _name(value: Any) -> str:
    """Название из справочника бэкенда: {id, name} или null."""
    return (value or {}).get("name") or ""


def _names(values: Any) -> list[str]:
    return [_name(value) for value in values or []]


def _unique(values: list[Any]) -> list[Any]:
    return list(dict.fromkeys(value for value in values if value is not None))


def _money(value: str | None) -> int | None:
    return round(float(value)) if value else None


def _numbers(text: str) -> list[int]:
    return [int(number) for number in re.findall(r"\d+", text)]


# ---------- Менти ----------


def _student_level(levels: list[str]) -> str:
    """Уровень менти — по самому высокому уровню его навыков."""
    text = " ".join(levels).lower()
    if "продвин" in text or "эксперт" in text:
        return "advanced"
    if "уверен" in text or "средн" in text:
        return "intermediate"
    return "basic"


def _student(
    user_id: str, first_name: str, data: dict[str, Any], levels: list[str], availability: Any
) -> StudentProfile | None:
    skills = _unique([SKILLS.get(name) for name in _names(data.get("skills"))])
    tasks = _unique([TASKS.get(name) for name in _names(data.get("tasks"))])
    # Без навыков и задач подбору не с чем сравнивать
    if not skills or not tasks:
        return None
    goal = (data.get("goals") or [None])[0] or {}
    return StudentProfile(
        id=user_id,
        first_name=first_name or "Менти",
        city=_name(data.get("city")),
        language=LANGUAGES.get(_name(data.get("language")), Language.RU),
        skills=skills,
        level=_student_level(levels),
        tasks=tasks,
        format=FORMATS.get(_name(data.get("format")), Format.ONLINE),
        availability=AVAILABILITY.get(_name(availability), Availability.H_3_5),
        budget_from=_money(data.get("budgetFrom")),
        budget_to=_money(data.get("budgetTo")),
        goal=(goal.get("text") or "")[:1000],
        deadline=DEADLINES.get(_name(goal.get("deadline")), Deadline.M6_PLUS),
    )


def student_from_profile(profile: dict[str, Any]) -> StudentProfile | None:
    """Своя анкета менти (/me/mentee-profile)."""
    personal = profile.get("personal") or {}
    data = {**profile, "city": personal.get("city"), "language": personal.get("language")}
    levels = [_name(item.get("level")) for item in profile.get("ownedSkills") or []]
    return _student(profile["userId"], personal.get("firstName") or "", data, levels, profile.get("weeklyAvailability"))


def student_from_card(card: dict[str, Any]) -> StudentProfile | None:
    """Карточка менти, которую видит ментор (/mentees/{id}); уровней навыков в ней нет."""
    return _student(card["userId"], card.get("firstName") or "", card, [], card.get("availability"))


# ---------- Ментор ----------


def _position(name: str) -> Position:
    if name in Position._value2member_map_:
        return Position(name)
    rules = [
        (r"аналит", Position.DATA_ANALYST),
        (r"ml|data|машин", Position.ML_ENGINEER),
        (r"front|фронт", Position.FRONTEND),
        (r"граф", Position.GRAPHIC_DESIGNER),
        (r"дизайн|ux|ui", Position.UX_UI),
        (r"тест|qa", Position.QA),
        (r"маркет", Position.MARKETER),
        (r"лид|lead|cto", Position.TEAM_LEAD),
        (r"менеджер|продукт|product|manager", Position.PROJECT_MANAGER),
    ]
    return next((position for pattern, position in rules if re.search(pattern, name, re.I)), Position.BACKEND)


def _experience(name: str) -> Experience:
    if re.search(r"менее|меньше", name, re.I):
        return Experience.UNDER_1
    if re.search(r"более|больше|\+", name, re.I):
        return Experience.OVER_10
    code = "-".join(str(number) for number in _numbers(name)[:2])
    return Experience(code) if code in Experience._value2member_map_ else Experience.YEARS_3_5


def _skill_level(name: str) -> str:
    text = name.lower()
    if "эксперт" in text:
        return "expert"
    if "продвин" in text:
        return "advanced"
    if "уверен" in text or "средн" in text:
        return "confident"
    return "basic"


def _price_model(name: str) -> str:
    text = name.lower()
    if "пакет" in text:
        return "package"
    if "сесси" in text:
        return "session"
    if "месяч" in text or "месяц" in text:
        return "month"
    return "hour"


def mentor_from_card(mentor: dict[str, Any]) -> MentorProfile | None:
    """Карточка ментора из поиска (/mentors, /mentors/{id}); None — его навыков подбор не знает."""
    skills: dict[Skill, str] = {}
    for item in mentor.get("skills") or []:
        skill = SKILLS.get(_name(item.get("skill")))
        if skill:
            skills[skill] = _skill_level(_name(item.get("level")))
    if not skills:
        return None
    directions = _unique([DIRECTIONS.get(name) for name in _names(mentor.get("directions"))])
    rating = mentor.get("rating")
    return MentorProfile(
        id=mentor["userId"],
        first_name=mentor.get("firstName") or "",
        city=_name(mentor.get("city")),
        language=LANGUAGES.get(_name(mentor.get("language")), Language.RU),
        position=_position(_name(mentor.get("position"))),
        experience=_experience(_name(mentor.get("experience"))),
        skills=skills,
        directions=directions or [Direction.CAREER],
        format=FORMATS.get(_name(mentor.get("format")), Format.ONLINE),
        availability=AVAILABILITY.get(_name(mentor.get("availability")), Availability.H_3_5),
        price_model=_price_model(_name(mentor.get("pricingModel"))),
        price=round(float(mentor.get("price") or 0)),
        free_trial=bool(mentor.get("hasFreeTrial")),
        rating=min(rating, 5) if rating and rating >= 1 else None,
        reviews_count=mentor.get("reviewCount") or 0,
        completed_mentorships=mentor.get("completedMentorshipCount") or 0,
    )
