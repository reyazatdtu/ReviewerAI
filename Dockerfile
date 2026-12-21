FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
ENV VITE_AGENT_STANDALONE=true
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 REVIEWER_STATIC=/app/static
COPY agent/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --create-home reviewer
COPY agent/reviewer/ ./reviewer/
COPY --from=web /web/dist ./static/
USER reviewer
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "reviewer.api:app", "--host", "0.0.0.0", "--port", "8000"]
