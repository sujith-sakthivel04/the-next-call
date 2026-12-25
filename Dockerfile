# The public demo: the built screen and its read-mostly API in one container. It holds no keys and needs none.
FROM node:22-slim AS screen
WORKDIR /screen
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY src src
COPY data/demo/run.json data/demo/run.json
COPY --from=screen /screen/dist frontend/dist
RUN useradd --system demo
USER demo
ENV HOST=0.0.0.0 PORT=8080 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "backend/demo_server.py"]
