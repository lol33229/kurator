# ML-сервис «Куратора»: подбор, модерация, чат-бот, база знаний и диалоги с куратором
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    KURATOR_DATA_DIR=/data

WORKDIR /app

COPY pyproject.toml ./
COPY kurator_ml ./kurator_ml
RUN pip install . && rm -rf build *.egg-info

# База знаний и диалоги с куратором; на сервере сюда подключают постоянный том
RUN useradd --create-home kurator && mkdir -p /data && chown kurator /data
VOLUME ["/data"]
USER kurator

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8001/health', timeout=4)"

CMD ["uvicorn", "kurator_ml.main:app", "--host", "0.0.0.0", "--port", "8001"]
