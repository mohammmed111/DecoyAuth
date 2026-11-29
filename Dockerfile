FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install CPU-only PyTorch first, then backend dependencies
COPY web/backend/requirements.txt /app/web/backend/requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir -r /app/web/backend/requirements.txt

# Copy trained ML models and FastAPI backend
COPY ml/ /app/ml/
COPY web/backend/ /app/web/backend/

# Ensure SQLite data directory is writable for Hugging Face Spaces non-root UID 1000
RUN mkdir -p /app/web/backend/data && \
    chmod -R 777 /app/web/backend

WORKDIR /app/web/backend

EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
