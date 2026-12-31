# The public demo: the built screen and its read-mostly API in one container. It holds no keys and needs none.
# Without DATABASE_URL it starts a small Postgres of its own, for hosts that offer no lasting free database.
FROM node:22-slim AS screen
WORKDIR /screen
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM python:3.12-slim-trixie AS python
WORKDIR /app
COPY backend/requirements.txt backend/requirements.lock backend/
RUN pip install --no-cache-dir -r backend/requirements.txt -c backend/requirements.lock

# Both images are Debian trixie, so Python runs beside Postgres as it is.
FROM postgres:16-trixie
COPY --from=python /usr/local /usr/local
WORKDIR /app
COPY backend backend
COPY src src
COPY data/demo/run.json data/demo/run.json
COPY --from=screen /screen/dist frontend/dist
RUN ldconfig && python -m compileall -q backend src && useradd --system demo && install -d -o demo /srv/pg
USER demo
ENV PGDATA=/srv/pg HOST=0.0.0.0 PORT=8080 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
# An empty database for hosts that offer none. Trusting local connections is fine: only this container can make them.
RUN initdb -U demo -A trust -E UTF8 --locale=C.UTF-8 --no-sync
EXPOSE 8080
ENTRYPOINT []
CMD ["python", "backend/demo_online.py"]
