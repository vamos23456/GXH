****# GLXH Python Backend (Migration Start)

## 1. Install

```bash
cd /Users/jason/GXH/GLXHMigration/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## 2. Run

```bash
cd /Users/jason/GXH/GLXHMigration/backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

## 3. API

- `GET /health`
- `GET /metrics`
- `POST /api/noise/calculate`
- `POST /api/noise/calculate-batch`
- `POST /api/noise/grid`
- `POST /api/noise/exposure`
- `POST /api/route/validate`
- `POST /api/route/stats`
- `POST /api/route/bounds`
- `POST /api/route/compute`
- `GET /api/custom-routes`
- `POST /api/custom-routes`
- `GET /api/custom-routes/{file_name}`
- `DELETE /api/custom-routes/{file_name}`
- `GET /api/custom-routes-stats`
- `GET /api/flights`
- `POST /api/flights`
- `DELETE /api/flights/{file_name}`
- `GET /api/meta/algorithm-budgets`

Swagger UI:

- `http://127.0.0.1:8000/docs`

## 4. Frontend toggle (second batch)

Set the frontend env flags in `/Users/jason/GXH/GLXHMigration/.env`:

```bash
VITE_USE_PY_BACKEND=true
VITE_USE_PY_NOISE=true
VITE_PY_API_BASE_URL=
VITE_PY_API_PROXY_TARGET=http://127.0.0.1:8000
```

- `VITE_PY_API_BASE_URL` empty means use Vite proxy (`/api` -> backend).
- If frontend/backend are deployed separately, set `VITE_PY_API_BASE_URL=http://your-api-host:8000`.

## 5. Integration tests

Run (after dependencies are installed in your Python env):

```bash
cd /Users/jason/GXH/GLXHMigration/backend
python3 -m unittest tests.test_integration_api -v
python3 -m unittest tests.test_smoke_system -v
python3 -m unittest tests.test_algorithm_optimization -v
```
