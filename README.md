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

**Frontend** (`frontend/`): React 19, TypeScript 6, Vite 8, Chakra UI 3,
Tailwind CSS 4, TanStack Query 5, MapLibre GL, Framer Motion, Bun.

**Backend** (`backend/`): Python 3.12, Django 6.1, Django Ninja,
django-environ, django-cors-headers, requests, uv, SQLite (stateless API).

**External APIs:** GraphHopper (geocoding + routing), Open-Meteo (weather).

## Getting started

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
