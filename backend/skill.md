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
- **One-line description (root `README.md`):** "Weather Aware Truck Routing".
- **Shape:** full-stack application with a Python/Django backend (`backend/`) and a
  React/Vite frontend (`frontend/`). The two halves are currently independent; there is
  **no API layer connecting them yet**.
- **Backend's intended role (INFERRED from the project name and frontend dependencies):**
  - Serve as the data/authority layer for truck routing decisions influenced by weather.
  - Eventually expose an HTTP API (JSON) consumed by the React frontend (which already
    ships `axios` and `@tanstack/react-query`).
  - Likely concerns: road/route data, truck/fleet data, weather conditions, and routing
    recommendations that weigh weather risk. **None of these exist in code yet.**
- **Maturity:** **greenfield scaffold.** The backend is a vanilla `django-admin
  startproject` output plus a `uv`-generated package stub. There are **no custom Django
  apps, models, views, serializers, API endpoints, migrations, or tests**.

### 1.1 Important external document (not yet ingested)

- A file `fs-assessment-spotter.pdf` sits at the repository root (untracked). It is
  presumably the assessment/specification for the project. An AI agent could not read its
  contents (PDF ingestion unsupported in the session where this document was authored).
  **If you need the spec's requirements represented here, obtain them from the user and
  add them in a new section.** Do not invent requirements from the filename.

---

## 2. Tech Stack & Toolchain

| Concern | Choice | Evidence |
| --- | --- | --- |
| Language | Python **≥ 3.12** | `pyproject.toml` `requires-python = ">=3.12"`; `backend/.python-version` = `3.12` |
| Package manager | **uv** | `backend/uv.lock` present; `pyproject.toml` `[build-system]` uses `uv_build>=0.12.2,<0.13.0` |
| Web framework | **Django ≥ 6.1.4** | `pyproject.toml` dependency `django>=6.1.4`; `settings.py` docstring says generated with Django 6.1.4 |
| Database | **SQLite** | `DATABASES["default"]["ENGINE"] = "django.db.backends.sqlite3"`, `NAME = BASE_DIR / "db.sqlite3"` |
| ASGI/WSGI | Both generated | `config/asgi.py`, `config/wsgi.py` |
| App server | None configured (use Django dev server / `runserver`) | no Gunicorn/Uvicorn dependency |
| API framework | **None** | no Django REST Framework, no Ninja, no `django-cors-headers` |
| Env/config management | **None** | no `python-dotenv`, `environs`, `django-environ` |
| Testing | **None** | no pytest / coverage config or dependency |
| Lint/format | **None** | no Ruff/Black config in `pyproject.toml` |

**Total declared dependencies:** exactly one — `django>=6.1.4`.

---

## 3. Directory & File Map

All paths are relative to the repository root. `BASE_DIR` inside Django resolves to
`backend/` (see §5).

```
backend/
├── .python-version          # "3.12" — pins Python for uv/pyenv
├── README.md                # EMPTY file (0 bytes) — no docs yet
├── manage.py                # Django CLI entry point
├── pyproject.toml           # Project metadata, deps, uv build config
├── uv.lock                  # uv-generated lockfile (committed)
├── config/                  # Django *project* package (settings/urls/ASGI/WSGI)
│   ├── __init__.py          # empty
│   ├── asgi.py              # ASGI application callable
│   ├── settings.py          # all Django configuration (see §5)
│   ├── urls.py              # root URLconf (see §7)
│   └── wsgi.py              # WSGI application callable
└── src/
    └── backend/
        └── __init__.py      # uv package stub with main() (see §9)
```

> **Note:** `backend/.venv/` exists locally (a uv-created virtual environment). It is not
> tracked by git (uv places its own ignore rules inside it). Never commit it or edit
> files inside it.

> **Feature-module structure (rule in `backend/rules.md`):** there are no feature modules
> yet. When features are added, give each one its own folder containing *everything*
> about it — models, views/endpoints, serializers, services/business logic, `urls.py`,
> tests, and feature-specific helpers — co-located rather than scattered across shared
> global files. Register each new app in `INSTALLED_APPS` (§5) and include its URLs from
> `config/urls.py` (§7). Put only genuinely shared code in a common module, and reuse
> existing components before creating new ones.

### File-by-file responsibilities

- **`backend/manage.py`** — standard Django management utility. Sets
  `DJANGO_SETTINGS_MODULE=config.settings`, imports
  `django.core.management.execute_from_command_line`, and raises a helpful `ImportError`
  if Django is missing/unimportable. All management commands go through this file.
- **`backend/pyproject.toml`** — project name `backend`, version `0.1.0`, description
  `"Add your description here"` (placeholder, still untouched), readme `README.md`,
  author `SplinterSword <sparshj2003@gmail.com>`, `requires-python = ">=3.12"`,
  dependency `django>=6.1.4`, console script `backend = "backend:main"`, build backend
  `uv_build>=0.12.2,<0.13.0`.
- **`backend/uv.lock`** — committed lockfile; regenerate with `uv lock` when dependencies
  change. Do not hand-edit.
- **`backend/.python-version`** — `3.12`; used by uv/pyenv to pick the interpreter.
- **`backend/README.md`** — empty; a good place to document setup once the project
  stabilizes.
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

- The first `runserver` will warn about **unapplied migrations** because no `db.sqlite3`
  exists yet — run `uv run python manage.py migrate` first.
- `runserver` binds to `127.0.0.1:8000` by default. The frontend (Vite) typically runs on
  `5173`; cross-origin requests will be blocked until CORS is configured (see §11).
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
| `SECRET_KEY` | `'django-insecure-xpd9x73&rxi#y*haqshh(s!*lopn1rzk9e=h%j-9c1vqcw31s3'` | Hardcoded, insecure, committed. Must be replaced with an environment variable before any production use. |
| `DEBUG` | `True` | Development only. Must be `False` in production. |
| `ALLOWED_HOSTS` | `[]` | With `DEBUG=True` Django permits localhost; any other host (or `DEBUG=False`) will 400 until hosts are added. |
| `INSTALLED_APPS` | Only defaults: `django.contrib.admin`, `auth`, `contenttypes`, `sessions`, `messages`, `staticfiles` | **No custom apps registered.** Any new app must be added here. |
| `MIDDLEWARE` | Default stack: `SecurityMiddleware`, `SessionMiddleware`, `CommonMiddleware`, `CsrfViewMiddleware`, `AuthenticationMiddleware`, `MessageMiddleware`, `XFrameOptionsMiddleware` | Stock; no CORS middleware present. |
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

**Settings file provenance:** generated by `django-admin startproject` with Django 6.1.4;
aside from the `MAILERS` block it is unmodified stock output. There is **no**
`settings/` package split, no environment-specific settings modules, and no reading of
environment variables anywhere in the backend.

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
dependencies = ["django>=6.1.4"]

[project.scripts]
backend = "backend:main"

[build-system]
requires = ["uv_build>=0.12.2,<0.13.0"]
build-backend = "uv_build"
```

**Not installed (commonly needed next — INFERRED / NOT YET IMPLEMENTED):**

- `djangorestframework` or `django-ninja` — for a JSON API.
- `django-cors-headers` — to let the Vite frontend call the API cross-origin.
- `django-environ` / `python-dotenv` — for env-based secrets and config.
- A production DB driver (e.g. `psycopg[binary]`) — currently SQLite only.
- `pytest` / `pytest-django` or use of Django's built-in `TestCase` — no tests exist.
- `ruff` / `black` / `mypy` — no linting or type checking configured.

Always run `uv add <pkg>` (then commit the updated `pyproject.toml` and `uv.lock`) rather
than editing dependency files by hand.

---

## 7. URLs / API Surface

`backend/config/urls.py` currently contains only:

```python
from django.contrib import admin
from django.urls import path

urlpatterns = [
    path('admin/', admin.site.urls),
]
```

- **No application routes**, no `include()` calls, no health check, no API endpoints, no
  root path.
- There is no `api/` package, no views, no serializers, and no URL names beyond Django's
  admin.
- When adding endpoints, register them in this file (or in an app-level `urls.py` pulled
  in with `include()`), and add the app to `INSTALLED_APPS` first.

---

## 8. Database & Migrations State

- Engine: SQLite; path `backend/db.sqlite3` (i.e. `BASE_DIR / "db.sqlite3"`).
- **No `db.sqlite3` file exists yet** in the working tree, and **no migrations have been
  created or applied** (no app migration directories exist).
- Only Django's built-in apps have migration history to apply. Run:
  `uv run python manage.py migrate` before `runserver` to avoid warnings and to create the
  admin/auth tables.
- When you add the first custom app with models: `uv run python manage.py makemigrations
  <app>` then `migrate`, and commit the generated migration files.
- The root `.gitignore` is minimal (contains only `opencode.json`). Consider adding
  `db.sqlite3`, `__pycache__/`, `*.py[cod]`, `backend/.venv/`, etc. before committing a
  database file — raise this with the user rather than silently committing artifacts.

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

1. **Security:** `SECRET_KEY` is hardcoded and committed; `DEBUG=True`; `ALLOWED_HOSTS=[]`.
   Fix all three before deployment.
2. **No CORS:** the frontend (Vite, likely `http://localhost:5173`) cannot call the Django
   dev server cross-origin until `django-cors-headers` (or equivalent) is added and
   configured in `INSTALLED_APPS`, `MIDDLEWARE`, and settings.
3. **CSRF:** `CsrfViewMiddleware` is active. API design must account for CSRF (exempt
   endpoints or use tokens) once POST/PUT endpoints exist.
4. **Email:** `MAILERS` console backend means outgoing mail is printed to stdout, not
   delivered.
5. **Static files:** only `STATIC_URL='static/'` is set; no `STATIC_ROOT`, no
   `collectstatic` configuration for production.
6. **Empty documentation:** `backend/README.md` is empty; `pyproject.toml` description is
   still the placeholder `"Add your description here"`.
7. **Git hygiene:** minimal root `.gitignore`; be careful not to commit `.venv`,
   `db.sqlite3`, or `__pycache__`.
8. **No tests / CI:** nothing enforces correctness; add tests as features land.
9. **Django 6.1** is a very new/rolling version — when consulting docs, verify against the
   installed version (`uv run python -c "import django; print(django.get_version())"`).

---

## 11. Frontend Context (for integration work — INFERRED)

The frontend is a separate Vite + React 19 + TypeScript app in `frontend/`. Relevant
dependencies for backend integration:

- `axios` — HTTP client.
- `@tanstack/react-query` — server-state/data fetching.
- `@chakra-ui/react`, `@emotion/react`, `next-themes`, `tailwindcss` — UI/styling.
- Scripts: `dev` (vite), `build` (`tsc -b && vite build`), `lint`, `preview`.

Implication: when the backend gains an API, it should serve JSON (DRF/Ninja) at stable
paths, enable CORS for the Vite origin, and the frontend can consume it with
`axios` + `react-query`. No API contract exists yet — define one with the user before
implementing endpoints.

---

## 12. Repo & History Context

- Git history (most recent first):
  - `f4ff9b9` — `setup(frontend): chakra ui`
  - `dba5c0a` — `setup: initial setup of the project done` (backend scaffold added here)
  - `7cb2ae7` — `Initial commit`
- Tracked backend files: `.python-version`, `README.md`, `config/{__init__,asgi,settings,urls,wsgi}.py`, `manage.py`, `pyproject.toml`, `src/backend/__init__.py`, `uv.lock`.
- At the time of authoring, the only untracked root file was `fs-assessment-spotter.pdf`.
- `.gitignore` (root) ignores only `opencode.json`; `frontend/.gitignore` ignores
  `node_modules`.

---

## 13. Agent Checklist — Before You Code

- [ ] Re-read this document and `backend/rules.md`; confirm nothing has drifted (run `git status`, open `settings.py`).
- [ ] Follow the rules: **YAGNI** (no speculative work), **feature-module structure** (co-locate everything for a feature), and **reuse existing components/helpers** before creating new ones.
- [ ] Clarify with the user what the backend must actually do (the PDF spec may define this).
- [ ] Move secrets/`DEBUG`/`ALLOWED_HOSTS` to environment variables before exposing the app.
- [ ] Add `django-cors-headers` if/when the frontend calls the API.
- [ ] Create a Django app (`uv run python manage.py startapp <name>`), add it to
      `INSTALLED_APPS`, then add models/urls.
- [ ] Define the API contract with the frontend side before writing endpoints.
- [ ] Run `makemigrations` + `migrate` after model changes; commit migration files.
- [ ] Add tests for new behavior; run `uv run python manage.py test`.
- [ ] Update `backend/README.md` and this skill file whenever anything is added, removed, or changed (living documentation) — do this in the same change.
