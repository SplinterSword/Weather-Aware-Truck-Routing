---
name: backend-context
description: >
  Exhaustive reference for the Weather-Aware-Truck-Routing Django backend. Use this
  whenever you work in the `backend/` directory — adding apps, models, API endpoints,
  migrations, settings, tests, or tooling — or whenever you need to know the backend's
  exact current state, toolchain, conventions, and known gaps. This document records
  what actually exists (verified from source) and clearly labels anything that is only
  inferred intent.
---

# Backend Context — Weather-Aware Truck Routing

> **Purpose.** Single source of truth for an AI agent working on this backend. Read this
> before changing anything. Everything under "Current State" was verified by reading the
> actual files. Anything speculative is explicitly marked **INFERRED** or **NOT YET
> IMPLEMENTED**. Do not assume features exist just because a section describes them as a
> future direction.

---

## Governing rules (canonical source: `backend/rules.md`)

**All work in this backend must follow `rules.md` (repo-wide baseline) and
`backend/rules.md` (backend-specific detail).** Those files are authoritative; this
section is only a summary. In short:

- **YAGNI** — build only what is needed now; no speculative features, layers, or abstractions.
- **Living documentation** — update this `skill.md` in the **same change** whenever anything is added or updated; it must always reflect current reality.
- **Feature-module structure** — organize by feature; each feature's folder holds *everything* about that feature (models, views/endpoints, serializers, services, URLs, tests) co-located.
- **Reusable components** — prefer reusing/extracting components and helpers to avoid duplication, but only on real reuse (YAGNI still applies).
- **Toolchain** — backend uses **uv** (`uv sync`, `uv run ...`, `uv.lock`); frontend uses **Bun** (`bun install`, `bun run ...`, `bun.lock`) — never mix package managers (see root `rules.md`).

---

## 1. Project Overview

- **Repository / product name:** `Weather-Aware-Truck-Routing`.
- **One-line description (root `README.md`):** full-stack weather-aware truck routing app
  (3 truck routes, per-checkpoint weather risk, recommendation, 0–48 h heatmap).
- **Shape:** full-stack application with a Python/Django backend (`backend/`) and a
  React/Vite frontend (`frontend/`). The halves are connected by one JSON endpoint,
  `POST /api/routes` (Django Ninja), implementing the locked contract in
  `frontend/src/features/routing/types.ts`.
- **Backend's role:** data/authority layer for truck routing decisions influenced by
  weather. **Implemented:** GraphHopper geocoding + up to 3 alternative routes,
  10/25/50-mi checkpoint sampling with ETAs, Open-Meteo weather at each checkpoint
  hour, the PDF wind/rain/snow + load risk rules, route summaries (risk miles,
  average risk), the PDF recommendation ranking and the 0–48 h corridor forecast
  heatmap along the recommended route.
- **Maturity:** one feature app (`routing/`, stateless — no models, no migrations
  needed) with 103 unit/contract tests. Settings are env-driven; CORS is enabled for
  the Vite origin; the endpoint was verified end-to-end against live GraphHopper and
  Open-Meteo data and the React UI.

### 1.1 Important external document

- `fs-assessment-spotter.pdf` sits at the repository root (untracked). It is the
  assessment spec (Spotter, "Weather-Aware Truck Routing"): user enters origin &
  destination, departure date/time, load weight; app generates 3 route options,
  samples weather every 10/25/50 mi at each checkpoint's ETA, applies the PDF
  wind/rain/snow + load risk rules, recommends a route (fewest severe miles →
  fewest high miles → lowest average risk → shortest time), and shows routes,
  checkpoints, ETAs and a 0–48 h corridor heatmap on a map. Current backend
  state: everything except the forecast heatmap is implemented.

---

## 2. Tech Stack & Toolchain

| Concern | Choice | Evidence |
| --- | --- | --- |
| Language | Python **≥ 3.12** | `pyproject.toml` `requires-python = ">=3.12"`; `backend/.python-version` = `3.12` |
| Package manager | **uv** | `backend/uv.lock` present; `pyproject.toml` `[build-system]` uses `uv_build>=0.12.2,<0.13.0` |
| Web framework | **Django ≥ 6.1.4** | `pyproject.toml` dependency `django>=6.1.4`; `settings.py` docstring says generated with Django 6.1.4 |
| Database | **SQLite** | `DATABASES["default"]["ENGINE"] = "django.db.backends.sqlite3"`, `NAME = BASE_DIR / "db.sqlite3"` |
| ASGI/WSGI | Both generated | `config/asgi.py`, `config/wsgi.py` |
| App server | **Gunicorn 27** (WSGI, used by the Docker image) | `gunicorn` dependency; `backend/Dockerfile` CMD |
| API framework | **Django Ninja ≥1.8** (`django-ninja==1.8.0` installed) | `config/api.py` (`NinjaAPI`), `routing/api.py` (router) |
| CORS | **django-cors-headers 4.9.0** | `CorsMiddleware` first in `MIDDLEWARE` |
| Env/config management | **django-environ 0.14.0** | `config/settings.py` reads `backend/.env` (see `.env.example`) |
| HTTP client | **requests 2.34.2** | `routing/clients/graphhopper.py` |
| External APIs | GraphHopper (geocoding + directions); Open-Meteo (hourly weather client — no key, not yet wired into the endpoint) | `routing/clients/graphhopper.py`, `routing/clients/open_meteo.py` |
| Testing | Django built-in `TestCase` (no pytest) | `routing/tests/` — 103 tests |
| Lint/format | **None** | no Ruff/Black config in `pyproject.toml` |

**Total declared dependencies:** `django>=6.1.4`, `django-ninja`, `django-cors-headers`,
`django-environ`, `requests` (pinned in `uv.lock`).

---

## 3. Directory & File Map

All paths are relative to the repository root. `BASE_DIR` inside Django resolves to
`backend/` (see §5).

```
backend/
├── .dockerignore            # excludes .env, .venv/, db.sqlite3, caches, .git
├── Dockerfile               # python:3.12-slim + uv sync + non-root gunicorn image
├── .env                     # local secrets (gitignored) — GRAPHHOPPER_API_KEY etc.; DO NOT COMMIT
├── .env.example             # committed template of required env vars (no values)
├── .gitignore               # .env, .venv/, __pycache__/, *.py[cod], db.sqlite3
├── .python-version          # "3.12" — pins Python for uv/pyenv
├── README.md                # setup + API docs (see §4/§7)
├── manage.py                # Django CLI entry point
├── pyproject.toml           # Project metadata, deps, uv build config
├── uv.lock                  # uv-generated lockfile (committed)
├── config/                  # Django *project* package (settings/urls/ASGI/WSGI)
│   ├── __init__.py          # empty
│   ├── api.py               # NinjaAPI instance + exception handlers (400/502 mapping)
│   ├── asgi.py              # ASGI application callable
│   ├── settings.py          # env-driven Django configuration (see §5)
│   ├── urls.py              # root URLconf: /api/ -> Ninja, /admin/ (see §7)
│   └── wsgi.py              # WSGI application callable
├── routing/                 # the only feature app (stateless; no models)
│   ├── __init__.py
│   ├── admin.py             # generated stub (unused)
│   ├── api.py               # Router: POST /routes
│   ├── apps.py
│   ├── clients/
│   │   ├── __init__.py
│   │   ├── errors.py        # LocationNotFound (400), UpstreamError (502)
│   │   ├── graphhopper.py   # geocode/autocomplete + directions (3 alternatives), unit conversion
│   │   └── open_meteo.py     # batched hourly wind/rain/snow at checkpoint hours (no key)
│   ├── migrations/__init__.py
│   ├── models.py            # empty — no persistence by design
│   ├── schemas.py           # Ninja/Pydantic request+response schemas (locked contract)
│   ├── services/
│   │   ├── __init__.py
│   │   ├── forecast.py      # 25-mi corridor x 0-48 h heatmap cells (intensity + risk)
│   │   ├── plan.py          # orchestration: geocode -> directions -> sampling/weather/risk -> response
│   │   ├── recommendation.py# PDF ranking (no-travel -> severe -> high -> avg risk -> time) + tie-aware reason
│   │   ├── risk.py          # PDF weather thresholds + load rules -> risk level/reason
│   │   ├── sampling.py      # shared mile-walker (points_at_miles) + checkpoint ETAs (pure)
│   │   └── summary.py       # risk miles per level + average risk (pure)
│   └── tests/
│       ├── __init__.py
│       ├── test_api.py                  # endpoint contract/error tests (clients mocked)
│       ├── test_forecast.py             # corridor grid/intensity/risk tests (fake weather)
│       ├── test_graphhopper_client.py   # geocode/directions mapping tests (fake session)
│       ├── test_open_meteo.py           # weather batching/units/cache tests (fake session)
│       ├── test_recommendation.py       # ranking tie-breaks + reason tests (pure)
│       ├── test_risk.py                 # threshold/load-rule boundary tests (pure)
│       ├── test_sampling.py             # checkpoint/ETA interpolation tests (pure)
│       └── test_summary.py              # risk miles/average risk tests (pure)
└── src/
    └── backend/
        └── __init__.py      # uv package stub with main() (see §9)
```

> **Note:** `backend/.venv/` exists locally (a uv-created virtual environment). It is not
> tracked by git (uv places its own ignore rules inside it). Never commit it or edit
> files inside it.

> **Feature-module structure (rule in `backend/rules.md`):** `routing/` is the first
> feature module — schemas, API router, external clients, services and tests are all
> co-located inside it. `config/` holds only project wiring (settings, root URLs,
> NinjaAPI instance). New features get their own folder the same way.

### File-by-file responsibilities

- **`backend/manage.py`** — standard Django management utility. Sets
  `DJANGO_SETTINGS_MODULE=config.settings`, imports
  `django.core.management.execute_from_command_line`, and raises a helpful `ImportError`
  if Django is missing/unimportable. All management commands go through this file.
- **`backend/pyproject.toml`** — project name `backend`, version `0.1.0`, description
  `"Add your description here"` (placeholder, still untouched), readme `README.md`,
  author `SplinterSword <sparshj2003@gmail.com>`, `requires-python = ">=3.12"`,
  dependencies `django>=6.1.4`, `django-ninja`, `django-cors-headers`,
  `django-environ`, `requests`, console script `backend = "backend:main"`, build
  backend `uv_build>=0.12.2,<0.13.0`.
- **`backend/uv.lock`** — committed lockfile; regenerate with `uv lock` when dependencies
  change. Do not hand-edit.
- **`backend/.python-version`** — `3.12`; used by uv/pyenv to pick the interpreter.
- **`backend/README.md`** — setup, env vars, API contract summary, test commands.
- **`backend/.env`** — local secrets (gitignored). Currently holds
  `GRAPHHOPPER_API_KEY` and `GRAPHHOPPER_PROFILE=car` (see §10 risk 10). Note:
  django-environ rejects lines with spaces around `=` ("Invalid line" warning) —
  write `KEY=value` with no spaces.
- **`backend/.env.example`** — committed template listing every env var.
- **`backend/config/api.py`** — `NinjaAPI` instance; registers exception handlers
  (`LocationNotFound`→400, `UpstreamError`→502, Ninja `ValidationError`→400
  normalized from 422) and mounts the routing router.
- **`backend/routing/`** — see the file map in §3. `services/plan.py::plan_trip`
  orchestrates geocoding → directions → sampling → weather → risk → summary →
  recommendation; `clients/graphhopper.py` and `clients/open_meteo.py` are the only
  external-API code.
- **`backend/config/__init__.py`** — empty marker.
- **`backend/config/asgi.py`** — sets `DJANGO_SETTINGS_MODULE` and exposes
  `application = get_asgi_application()`. Standard generated file.
- **`backend/config/wsgi.py`** — sets `DJANGO_SETTINGS_MODULE` and exposes
  `application = get_wsgi_application()`. Standard generated file. `WSGI_APPLICATION`
  in settings points here.
- **`backend/config/settings.py`** — see §5.
- **`backend/config/urls.py`** — see §7.
- **`backend/src/backend/__init__.py`** — see §9.

---

## 4. How to Run (development workflows)

Commands assume uv is installed and you are in `backend/`. All Django management commands
should be run as `uv run python manage.py <command>` so the correct environment and
`DJANGO_SETTINGS_MODULE` are used.

```bash
cd backend

# Install / sync dependencies from the lockfile (creates .venv if absent)
uv sync

# Run any management command through uv
uv run python manage.py check
uv run python manage.py makemigrations
uv run python manage.py migrate
uv run python manage.py createsuperuser
uv run python manage.py runserver            # default http://127.0.0.1:8000/

# Add a dependency and refresh the lockfile
uv add <package>
uv add --dev <package>

# Enter the environment manually (alternative to prefixing with `uv run`)
source .venv/bin/activate
python manage.py runserver
```

Notes:

- Copy `.env.example` to `.env` and set at least `GRAPHHOPPER_API_KEY` (no spaces
  around `=`). Without it the API returns 502 "not configured". All other vars have
  dev-friendly defaults in `settings.py`.
- `uv run python manage.py migrate` was already run once locally (creates
  `db.sqlite3` for admin/auth tables; the `routing` app has no models).
- `runserver` binds to `127.0.0.1:8000` by default. CORS allows the Vite origin
  (`http://localhost:5173` by default; override with `CORS_ALLOWED_ORIGINS`).
- Tests: `uv run python manage.py test routing` (103 tests, no network — the
  GraphHopper client is mocked/faked).
- Frontend integration: run the frontend with
  `VITE_API_URL=http://127.0.0.1:8000 bun run dev` (mock mode is the default);
  verified end-to-end (real Chicago→Dallas routes render in the UI).
- `admin/` is available at `http://127.0.0.1:8000/admin/`; create a superuser with
  `createsuperuser`.
- The `backend` console script (`backend = "backend:main"`) only prints
  `"Hello from backend!"` — it is a uv stub, not a server launcher. Use `manage.py` to
  run the app.

---

## 5. Settings Reference (`backend/config/settings.py`) — Exhaustive

`BASE_DIR = Path(__file__).resolve().parent.parent` → resolves to `backend/`.

| Setting | Current value | Implication / notes |
| --- | --- | --- |
| `SECRET_KEY` | `env("DJANGO_SECRET_KEY", default="django-insecure-dev-only-...")` | Env-driven; dev-only fallback. Set `DJANGO_SECRET_KEY` in `.env` before any exposure. |
| `DEBUG` | `env("DJANGO_DEBUG", default=True)` | Dev-friendly default `True`; set `False` in production. |
| `ALLOWED_HOSTS` | `env("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])` | Env-driven list. |
| `INSTALLED_APPS` | Defaults + `corsheaders`, `routing` | The `routing` feature app is registered here. |
| `MIDDLEWARE` | `CorsMiddleware` first, then the default stack | CORS must be first so preflight works. |
| `CORS_ALLOWED_ORIGINS` | `env(..., default=["http://localhost:5173", "http://127.0.0.1:5173"])` | Vite dev origin(s); add ports/hosts as needed. |
| `GRAPHHOPPER_*` | `API_KEY` (env, default `""`), `BASE_URL` (default `https://graphhopper.com/api/1`), `PROFILE` (default `truck`) | Current local `.env` sets `PROFILE=car` — see §10 risk 10. |
| `ROOT_URLCONF` | `'config.urls'` | Root URLconf is `config/urls.py`. |
| `TEMPLATES` | DjangoTemplates backend, `DIRS: []`, `APP_DIRS: True`, context processors: `request`, `auth`, `messages` | No global template directory configured. |
| `WSGI_APPLICATION` | `'config.wsgi.application'` | Standard. |
| `DATABASES` | `default`: engine `django.db.backends.sqlite3`, `NAME = BASE_DIR / 'db.sqlite3'` | SQLite file at `backend/db.sqlite3`; not created yet. Swap to Postgres/etc. for production. |
| `AUTH_PASSWORD_VALIDATORS` | Defaults: `UserAttributeSimilarityValidator`, `MinimumLengthValidator`, `CommonPasswordValidator`, `NumericPasswordValidator` | Standard. |
| `LANGUAGE_CODE` | `'en-us'` | — |
| `TIME_ZONE` | `'UTC'` | All timestamps naive/UTC-aware via `USE_TZ`. |
| `USE_I18N` | `True` | — |
| `USE_TZ` | `True` | Timezone-aware datetimes; keep this on. |
| `STATIC_URL` | `'static/'` | Note: no leading slash (Django-generated default for this version). |
| `MAILERS` | `{'default': {'BACKEND': 'django.core.mail.backends.console.EmailBackend'}}` | Generated block (Django 6.1 uses `MAILERS`-style email config here). Emails print to console in development — no real delivery. |

**Settings file provenance:** originally `django-admin startproject` output (Django
6.1.4), now env-driven via django-environ reading `backend/.env` (process env wins
over `.env` values). No `settings/` package split. Env vars: `DJANGO_SECRET_KEY`,
`DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `GRAPHHOPPER_API_KEY`,
`GRAPHHOPPER_BASE_URL`, `GRAPHHOPPER_PROFILE` (see `.env.example`).

---

## 6. Dependencies Detail

From `backend/pyproject.toml`:

```toml
[project]
name = "backend"
version = "0.1.0"
description = "Add your description here"
readme = "README.md"
authors = [{ name = "SplinterSword", email = "sparshj2003@gmail.com" }]
requires-python = ">=3.12"
dependencies = [
    "django>=6.1.4",
    "django-cors-headers",
    "django-environ",
    "django-ninja",
    "gunicorn",
    "requests",
]

[project.scripts]
backend = "backend:main"

[build-system]
requires = ["uv_build>=0.12.2,<0.13.0"]
build-backend = "uv_build"
```

**Installed and used:** Django Ninja (API), django-cors-headers, django-environ,
requests. **Not installed (NOT YET IMPLEMENTED):**

- A production DB driver (e.g. `psycopg[binary]`) — SQLite only; no models exist yet.
- `pytest` — tests use Django's built-in `TestCase`.
- `ruff` / `black` / `mypy` — no linting or type checking configured.

Always run `uv add <pkg>` (then commit the updated `pyproject.toml` and `uv.lock`) rather
than editing dependency files by hand.

---

## 7. URLs / API Surface

`backend/config/urls.py` mounts the Ninja API at `/api/` and keeps the admin:

```python
urlpatterns = [
    path("api/", api.urls),          # config/api.py NinjaAPI instance
    path("admin/", admin.site.urls),
]
```

**Endpoints (all under `/api/`):**

| Method & path | Purpose | Errors |
| --- | --- | --- |
| `POST /api/routes` | Geocode origin/destination (GraphHopper), return up to 3 alternative routes with 10/25/50-mi checkpoints, weather risk, summaries and a recommendation in the locked `RouteResponse` shape. | 400 unknown place / invalid input (`{"detail": ...}`), 502 upstream failure |
| `GET /api/health` | Liveness probe → `{"status": "ok"}` (no external calls, no DB). | — |
| `GET /api/geocode?q=<text>&limit=5` | Type-ahead location suggestions for origin/destination: `[{label, lng, lat}]` via GraphHopper (limit clamped 1–5, responses cached 1 h). | 400 empty `q`, 502 upstream failure |

- Request: `{"origin", "destination", "departure_at" (ISO-8601, tz-aware), "load_weight_lb" (>0)}`.
- Response: `request_id` (UUID4), `origin`/`destination` waypoints, echoed
  `departure_at`/`load_weight_lb`, `recommended_route_id` (PDF ranking, see
  `services/recommendation.py`), `routes[]` (`id` route-a/b/c, `label`,
  `summary{distance_mi, duration_min, average_risk, risk_miles}`, `geometry`
  [lng,lat], `sampling{"10":[...],"25":[...],"50":[...]}` with per-checkpoint
  `{mile, lng, lat, eta, weather{wind_mph, rain_in_hr, snow_in_hr}, risk, reason}`),
  `forecast.routes` with one hour-major corridor cell list per route:
  `{route_id, cells: [{hour (0–48), lng, lat, intensity (0–1), risk}]}`. Full
  schemas in `routing/schemas.py`.
- OpenAPI docs are auto-served by Ninja at `/api/docs`.
- Ninja views are CSRF-exempt, so the SPA can POST cross-origin without a token
  (verified). Validation errors are normalized to 400 in `config/api.py`.
- Upstream failures (bad key, GraphHopper 4xx/5xx, timeouts, malformed payloads)
  map to 502 via `UpstreamError`; geocode misses map to 400 via `LocationNotFound`.

---

## 8. Database & Migrations State

- Engine: SQLite; path `backend/db.sqlite3` (i.e. `BASE_DIR / "db.sqlite3"`). The file
  exists locally (migrated once) and is gitignored via `backend/.gitignore`.
- The `routing` app is **stateless by design**: `models.py` is empty and no migrations
  are needed (`makemigrations --check` reports no changes). Only Django's built-in apps
  have migration history. Run `uv run python manage.py migrate` on a fresh checkout.
- If a future slice adds models: `makemigrations <app>`, `migrate`, commit migrations.
- `backend/.gitignore` ignores `.env`, `.venv/`, `__pycache__/`, `*.py[cod]`,
  `db.sqlite3`. Never commit any of those.

---

## 9. The Dual-Package Quirk (`config` vs `src/backend`)

This is easy to trip over — read carefully.

- `config/` is the **Django project package**: it holds `settings.py`, `urls.py`,
  `asgi.py`, `wsgi.py`. `DJANGO_SETTINGS_MODULE=config.settings` in `manage.py` resolves
  here.
- `src/backend/` is the **uv/Python distribution package** named `backend`. With the
  `src/` layout, that module is what gets installed as the `backend` distribution, and
  the `[project.scripts] backend = "backend:main"` entry point resolves to:
  `backend/src/backend/__init__.py`:

  ```python
  def main() -> None:
      print("Hello from backend!")
  ```

- These are **two separate things despite the names**: `config` ≠ `backend`. Do not put
  Django settings in `src/backend/`, and do not assume `import backend` gives you Django
  project code.
- The `backend` console script is a leftover uv scaffold and does **not** run the server.

---

## 10. Conventions, Gotchas & Risks

1. **Security (production):** settings are env-driven now, but defaults are
   development-friendly (`DEBUG=True`, dev `SECRET_KEY` fallback, localhost hosts).
   Set real values in `.env` before any deployment.
2. **CORS:** enabled for `http://localhost:5173` / `127.0.0.1:5173` by default. A Vite
   server on another port (e.g. 5174) is blocked (`ERR_FAILED` in the browser) until
   its origin is added to `CORS_ALLOWED_ORIGINS`.
3. **CSRF:** resolved — Django Ninja views are CSRF-exempt, so the SPA POSTs without a
   token (covered by `test_success_without_csrf_token`).
4. **Email:** `MAILERS` console backend means outgoing mail is printed to stdout, not
   delivered.
5. **Static files:** only `STATIC_URL='static/'` is set; no `STATIC_ROOT`, no
   `collectstatic` configuration for production.
6. **Documentation:** `backend/README.md` now documents setup/API; `pyproject.toml`
   description is still the placeholder `"Add your description here"`.
7. **Git hygiene:** `backend/.gitignore` covers `.env`, `.venv/`, `db.sqlite3`,
   `__pycache__/`. The PDF at repo root is untracked.
8. **Tests / CI:** 15 Django tests exist (`routing/tests/`); no CI yet.
9. **Django 6.1** is a very new/rolling version — when consulting docs, verify against the
   installed version (`uv run python -c "import django; print(django.get_version())"`).
   Django Ninja 1.8.0 is compatible (verified via `manage.py check` + tests).
10. **GraphHopper profile availability (important):** the current API key's plan only
    allows profiles `car`, `bike`, `foot` — `truck` returns HTTP 400
    ("the profile parameter can only be one of [car, bike, foot] but was truck").
    The local `.env` therefore sets `GRAPHHOPPER_PROFILE=car`; the code/.env.example
    default is `truck` for when a plan with the truck profile is available. Free plan
    is also limited to 500 credits/day. Remove the `GRAPHHOPPER_PROFILE` line (or set
    it to `truck`) once upgraded.
11. **GraphHopper alternatives:** `algorithm=alternative_route` with
    `alternative_route.max_paths=3` (no `ch.disable`) returned 3 routes in live tests
    for both `car` and `truck` profiles (Chicago→Dallas). Geometries are full-detail
    (thousands of points); consider simplification in the weather/UI-performance slice.
12. **`.env` syntax:** django-environ rejects lines with spaces around `=`
    ("Invalid line" warning at startup) — always write `KEY=value`.
13. **Open-Meteo units (verified live):** with `wind_speed_unit=mph` and
    `precipitation_unit=inch`, `rain`/`showers` are inches and **`snowfall` is already
    in inches** (0.28 cm -> 0.11 in), despite the docs describing it as centimeters.
    Multi-coordinate requests return a JSON **list** in request order; single
    coordinates return an object. The client batches 50 coordinates per request and
    caches by (rounded coordinate, UTC hour) for the lifetime of the instance.
14. **Live request latency & size:** a Chicago→Dallas plan (3 routes, ~150 unique
    checkpoints each, 3 sampling intervals, ~40 corridor points × 49 h × 3 route
    forecasts) takes roughly 6 s and returns ~1.1 MB (~625 KB of route geometry +
    ~450 KB of forecast cells). The frontend axios timeout is 15 s.
15. **Open-Meteo rate limit:** rapid repeated searches can hit the minutely limit
    ("Minutely API request limit exceeded"), which surfaces as a 502. Each plan
    makes ~9–10 batched weather calls; wait a minute or cache across requests if
    this becomes common.
16. **Docker image:** `backend/Dockerfile` builds (verified with `docker build`).
    Its `CMD` runs gunicorn (installed as a dependency). The image needs platform
    env vars (`DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`,
    `GRAPHHOPPER_API_KEY`); it contains no `.env` or database.
17. **Autocomplete credits:** `GET /api/geocode` proxies GraphHopper's geocoder
    (prefix-friendly) and caches each query for 1 h in Django's default cache.
    The free plan is 500 credits/day, so keep the frontend debounce (300 ms) and
    3-character minimum in mind before raising limits.

---

## 11. Frontend Context (for integration work — INFERRED)

The frontend is a separate Vite + React 19 + TypeScript app in `frontend/`. Relevant
dependencies for backend integration:

- `axios` — HTTP client.
- `@tanstack/react-query` — server-state/data fetching.
- `@chakra-ui/react`, `@emotion/react`, `next-themes`, `tailwindcss` — UI/styling.
- Scripts: `dev` (vite), `build` (`tsc -b && vite build`), `lint`, `preview`.

**Status:** the backend endpoint exists (`POST /api/routes`, Django Ninja) and matches
the locked contract in `frontend/src/features/routing/types.ts`. Verified end-to-end:
frontend with `VITE_API_URL=http://127.0.0.1:8000` renders real GraphHopper routes
(weather panels show zero checkpoints until the weather slice lands). Mock mode
remains the frontend default when `VITE_API_URL` is unset.

---

## 12. Repo & History Context

- Git history (most recent first):
  - `f4ff9b9` — `setup(frontend): chakra ui`
  - `dba5c0a` — `setup: initial setup of the project done` (backend scaffold added here)
  - `7cb2ae7` — `Initial commit`
- Tracked backend files now also include `config/api.py`, `backend/.env.example`,
  `backend/.gitignore`, and the whole `routing/` feature app.
- `fs-assessment-spotter.pdf` is untracked at the repo root; `backend/.env` is
  untracked and gitignored.
- `.gitignore` (root) ignores only `opencode.json`; `frontend/.gitignore` ignores
  `node_modules` (+ build artifacts); `backend/.gitignore` ignores `.env`, `.venv/`,
  `db.sqlite3`, `__pycache__/`, `*.py[cod]`.

---

## 13. Agent Checklist — Before You Code

- [ ] Re-read this document and `backend/rules.md`; confirm nothing has drifted (run `git status`, open `settings.py`).
- [ ] Follow the rules: **YAGNI** (no speculative work), **feature-module structure** (co-locate everything for a feature), and **reuse existing components/helpers** before creating new ones.
- [x] Clarify scope with the user (PDF spec: geocoding+routing slice first, weather later).
- [x] Move secrets/`DEBUG`/`ALLOWED_HOSTS` to environment variables (dev defaults remain).
- [x] `django-cors-headers` added and configured for the Vite origin.
- [x] `routing` app created with schemas/API/clients/services/tests co-located.
- [x] API contract defined with the frontend (`frontend/.../types.ts`) before implementing.
- [ ] Run `makemigrations` + `migrate` after model changes; commit migration files.
- [ ] Add tests for new behavior; run `uv run python manage.py test`.
- [ ] Update `backend/README.md` and this skill file whenever anything is added, removed, or changed (living documentation) — do this in the same change.
