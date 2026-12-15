# Weather-Aware Truck Routing — Backend

Django 6.1 API (Django Ninja) for the Spotter weather-aware truck routing app.
`POST /api/routes` resolves origin and destination labels with GraphHopper,
returns up to 3 alternative routes, samples each route every 10/25/50 miles at
the checkpoint ETAs, fetches hourly weather from Open-Meteo, applies the PDF
wind/rain/snow and load risk rules, aggregates risk miles and recommends a
route using the PDF priority order. Responses follow the locked frontend
contract (`frontend/src/features/routing/types.ts`). The 0–48 h corridor
forecast heatmap is included: `forecast.routes` carries one hour-major
corridor cell list (hours 0–48, intensity, risk) per route.

## Setup

Requires [uv](https://docs.astral.sh/uv/) and Python 3.12 (via `.python-version`).

```bash
cd backend
uv sync
cp .env.example .env        # then fill in GRAPHHOPPER_API_KEY (no spaces around =)
uv run python manage.py migrate
uv run python manage.py runserver   # http://127.0.0.1:8000/
```

## Environment variables

See `.env.example`. The essentials:

| Variable | Default | Notes |
| --- | --- | --- |
| `GRAPHHOPPER_API_KEY` | — (required for live routing) | Without it the API returns 502. |
| `GRAPHHOPPER_PROFILE` | `truck` | Routing profile. Note: keys on GraphHopper's free plan only allow `car`/`bike`/`foot` — locally this is set to `car`. |
| `DJANGO_SECRET_KEY` | dev-only fallback | Set a real value outside local dev. |
| `DJANGO_DEBUG` | `True` | Set `False` in production. |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Comma-separated. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Vite dev server origins. |

`.env` lines must be `KEY=value` with no spaces around `=`.

## API

`POST /api/routes` — `Content-Type: application/json`, no auth.

Request:

```json
{
  "origin": "Chicago, IL",
  "destination": "Dallas, TX",
  "departure_at": "2026-12-16T08:00:00Z",
  "load_weight_lb": 38000
}
```

Response (200) follows the locked `RouteResponse` contract — see
`routing/schemas.py` for the exact shapes. `departure_at` must be
timezone-aware. Errors are `{"detail": "..."}` with status 400 (unknown place
or invalid input) or 502 (GraphHopper failure/misconfiguration). Interactive
OpenAPI docs: `http://127.0.0.1:8000/api/docs`.

`GET /api/geocode?q=<text>&limit=5` returns type-ahead suggestions
`[{label, lng, lat}]` for the origin/destination inputs (GraphHopper geocoder,
limit clamped to 1–5, identical queries cached for 1 h). An empty `q` returns
400; upstream failures return 502.

Frontend integration: run the frontend with
`VITE_API_URL=http://127.0.0.1:8000 bun run dev` (unset = frontend mock mode).

## Tests

```bash
uv run python manage.py check
uv run python manage.py makemigrations --check
uv run python manage.py test routing
```

Tests mock the GraphHopper HTTP layer — no network or API key needed.

## Layout

```
config/            Django project wiring (settings, URLs, NinjaAPI instance)
routing/           Feature app: schemas, API router, GraphHopper client,
                   trip-planning service, tests (stateless — no models)
```
