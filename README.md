# Weather-Aware Truck Routing

A full-stack web app that helps a truck driver choose the safest route by
balancing weather risk, load weight and travel time. Enter an origin,
destination, departure time and load weight; the app returns three route
options with checkpoints every 10/25/50 miles, weather risk at each
checkpoint's ETA, a recommended route and a 0–48 h corridor weather heatmap.

For architecture, algorithms, the API contract and deployment details, see
[technical_documentation.md](technical_documentation.md).

## Links

- **Live app:** https://weather-aware-truck-routing-phi-five.vercel.app/
- **Loom walkthrough:** _coming soon_

## Features

- Origin/destination autocomplete
- 3 real route alternatives
- Checkpoints every 10 / 25 / 50 mi with ETAs
- Hourly wind / rain / snow forecast at each checkpoint (Open-Meteo)
- Risk levels per the assessment thresholds, including load-weight rules
- Risk-mile summaries and the best-route recommendation
- MapLibre map: route lines, risk-colored checkpoints, per-route 0–48 h
  heatmap with an hour slider
- Dark/light theme and draggable floating panels

## Technologies

### Frontend (`frontend/`)

| Technology | Why it's used |
| --- | --- |
| React 19 | Component model for the single-screen planner UI |
| TypeScript 6 | Static typing; mirrors the locked API contract types |
| Vite 8 | Fast dev server and production build |
| Chakra UI 3 | Accessible UI primitives plus the navy/teal theme tokens |
| Tailwind CSS 4 | Global utility styles |
| TanStack Query 5 | Caching/state for route search and geocode suggestions |
| MapLibre GL 6 | Route lines, risk checkpoints and the forecast heatmap |
| Framer Motion | Floating-panel and toggle animations |
| Bun | Package manager, lockfile and script runner |

### Backend (`backend/`)

| Technology | Why it's used |
| --- | --- |
| Python 3.12 | Runtime |
| Django 6.1 | Web framework, settings, URL routing, admin |
| Django Ninja 1.8 | Typed JSON API with Pydantic validation |
| django-environ | Environment-driven settings from `.env` |
| django-cors-headers | Lets the Vercel/Vite origin call the API |
| requests | HTTP calls to the routing and weather APIs |
| uv | Dependency management and locked installs |
| SQLite | Django's default DB; the API is stateless (no app models) |
| GraphHopper API | Geocoding and routing: resolves origin/destination, then returns up to 3 route options in one request (the fastest route plus alternatives), each with full geometry, distance and travel time for comparison |
| Open-Meteo API | Hourly wind/rain/snow at checkpoint coordinates |

## Getting started

**Prerequisites:** [uv](https://docs.astral.sh/uv/) for the backend (it can install Python 3.12 for you), [Bun](https://bun.sh/) for the frontend, and a free [GraphHopper API key](https://graphhopper.com/dashboard/signup). Docker is only needed if you want to build the backend image.

### Backend

```bash
cd backend
uv sync
cp .env.example .env          # set GRAPHHOPPER_API_KEY (no spaces around =)
uv run python manage.py migrate
uv run python manage.py runserver   # http://127.0.0.1:8000
```

### Frontend

```bash
cd frontend
bun install
bun run dev                  # http://localhost:5173
```

`frontend/.env.development` points the SPA at `http://127.0.0.1:8000`.

## Project structure

### Backend

```
backend/
├── Dockerfile                 # production image (gunicorn)
├── .env.example               # required environment variables
├── manage.py
├── pyproject.toml / uv.lock
├── config/                    # Django project wiring
│   ├── api.py                 # NinjaAPI instance + error handlers
│   ├── settings.py
│   ├── urls.py
│   └── asgi.py / wsgi.py
├── routing/                   # the routing feature app
│   ├── api.py                 # POST /routes, GET /geocode
│   ├── schemas.py             # request/response contract
│   ├── clients/               # external APIs
│   │   ├── errors.py
│   │   ├── graphhopper.py     # geocoding + directions
│   │   └── open_meteo.py      # hourly weather
│   ├── services/              # domain logic
│   │   ├── plan.py            # orchestration
│   │   ├── sampling.py        # 10/25/50-mi checkpoints + ETAs
│   │   ├── risk.py            # PDF thresholds + load rules
│   │   ├── summary.py         # risk miles / average risk
│   │   ├── recommendation.py  # route ranking
│   │   └── forecast.py        # 0-48 h corridor grid
│   ├── tests/                 # 103 unit/contract tests
│   └── models.py              # empty: stateless API
└── src/backend/               # uv package stub (not used by Django)
```

### Frontend

```
frontend/
├── .env.development           # VITE_API_URL for local dev
├── index.html
├── package.json / bun.lock
├── vite.config.ts
├── public/                    # favicon, icons
└── src/
    ├── main.tsx / App.tsx
    ├── components/ui/         # shared Chakra primitives
    ├── config/                # app constants + theme
    ├── layouts/               # AppLayout (header + map stage)
    ├── routes/                # router table
    ├── types/  utils/         # shared types/helpers
    └── features/routing/      # the routing feature
        ├── types.ts           # locked API contract types
        ├── api/               # axios client + query hooks
        ├── hooks/             # debounce, geocode suggestions
        ├── state/             # last request/response context
        ├── utils/             # risk colors, formatting
        └── components/        # search bar, autocomplete, map,
                               # route cards, checkpoints, forecast slider
```

## Tests and checks

```bash
cd backend  && uv run python manage.py test routing
cd frontend && bun run lint && bun run build
```

## API

- `POST /api/routes` — plan a trip
- `GET /api/geocode?q=` — location suggestions
- `GET /api/health` — liveness

Interactive docs: `http://127.0.0.1:8000/api/docs`.

## Deployment

The backend ships as a Docker image (`backend/Dockerfile`, gunicorn). 

The frontend is a static Vite build suitable for Vercel.
