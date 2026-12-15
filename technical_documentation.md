# Technical Documentation

Deep dive into the Weather-Aware Truck Routing application: architecture,
algorithms, API contract, configuration, testing and deployment. For a quick
start see [README.md](README.md); for per-area working context see
[`backend/skill.md`](backend/skill.md) and [`frontend/skill.md`](frontend/skill.md).

---

## 1. Overview

The app helps a truck driver choose the safest route between two places by
balancing **weather risk**, **load weight** and **travel time**.

Input: origin, destination, departure date/time, load weight.
Output: up to three route options, each with:

- road geometry and distance/duration,
- checkpoints every **10 / 25 / 50 miles** with the truck's estimated arrival
  time (ETA) at each checkpoint,
- hourly weather at each checkpoint's ETA (wind, rain, snow),
- a risk level per checkpoint (PDF thresholds plus load rules),
- risk-mile summaries and an average risk score,
- a recommended route.

Plus a per-route **0–48 h corridor forecast** that drives the heatmap slider.

### 1.1 Assessment requirements → implementation

| Requirement (Spotter PDF) | Where implemented |
| --- | --- |
| Origin/destination, departure, load weight input | `frontend/.../TripSearchBar.tsx`, `LocationAutocomplete.tsx` |
| 3 route options | `GraphHopperClient.directions()` (`alternative_route.max_paths=3`) |
| Sample weather every 10/25/50 mi at checkpoint ETA | `services/sampling.py`, `services/plan.py` |
| Hourly weather at each ETA | `clients/open_meteo.py` |
| Wind/rain/snow risk thresholds | `services/risk.py` |
| Load rules (55 mph, 45–54 + >30k, 35–44 + >40k) | `services/risk.py` |
| Recommendation balancing risk and time | `services/recommendation.py` |
| Routes, checkpoints, risk, ETA, summaries on a map | `RouteMap.tsx`, `RouteCard.tsx`, `CheckpointList.tsx` |
| Weather heatmap + 0–48 h slider | `services/forecast.py`, `ForecastSlider.tsx` |

### 1.2 Design principles

- **Stateless API.** No models, no migrations, no user accounts; every request
  is computed from its payload and upstream APIs.
- **Backend owns the rules.** The frontend never recomputes risk; it renders
  what the API returns.
- **Feature modules.** All routing code lives in `backend/routing/` and
  `frontend/src/features/routing/`; shared UI primitives live in
  `frontend/src/components/ui/`.

---

## 2. Architecture

```
┌─────────────────────────┐   POST /api/routes        ┌───────────────────────────┐
│ React SPA (Vercel)      │   GET  /api/geocode       │ Django 6.1 + Ninja        │
│ Vite · Chakra · MapLibre│ ───────────────────────▶ │ routing/ feature app      │
└─────────────────────────┘   JSON                    └────────────┬──────────────┘
                                                                   │
                                      ┌────────────────────────────┼───────────────────────────┐
                                      ▼                            ▼                           ▼
                           GraphHopper Directions API     Open-Meteo Forecast API     (SQLite: unused
                           geocoding + 3 truck routes     hourly wind/rain/snow       by the API)
```

- The frontend is a static SPA; the only runtime dependency is the Django API.
- The Django API is the only component that holds the GraphHopper key.
- Open-Meteo needs no key.
- All timestamps are handled in UTC; the browser displays local time.

### 2.1 Technology stack

| Layer | Frontend | Backend |
| --- | --- | --- |
| Language | TypeScript 6 | Python 3.12 |
| Framework | React 19 + Vite 8 | Django 6.1 + Django Ninja 1.8 |
| UI / API | Chakra UI 3, Tailwind 4, Framer Motion, MapLibre GL 6 | Ninja schemas (Pydantic 2) |
| Data | TanStack Query 5, axios | requests, django-environ, django-cors-headers |
| Tooling | Bun, ESLint 10 | uv, Git, Gunicorn 27, Docker |
| Tests | none (lint + build) | Django `TestCase` (103 tests) |

---

## 3. Repository layout

```
Weather-Aware-Truck-Routing/
├── README.md                  # quick start
├── technical_documentation.md # this file
├── rules.md                   # repo-wide engineering rules
├── backend/                   # Django API (see §4)
│   ├── Dockerfile / .dockerignore
│   ├── .env.example           # env template (no secrets)
│   ├── config/                # project wiring: settings, urls, NinjaAPI, ASGI/WSGI
│   ├── routing/               # the routing feature app (clients, services, schemas, API, tests)
│   ├── manage.py
│   └── pyproject.toml / uv.lock
├── frontend/                   # React SPA (see §5)
│   ├── .env.development        # VITE_API_URL for local dev
│   ├── index.html
│   ├── package.json / bun.lock
│   └── src/
│       ├── App.tsx, main.tsx
│       ├── components/ui/     # shared Chakra snippets
│       ├── config/            # app constants + theme
│       ├── layouts/, routes/, types/, utils/
│       └── features/routing/  # the routing feature
├── backend/rules.md  frontend/rules.md
├── backend/skill.md  frontend/skill.md
└── AGENT.md                   # agent entry point
```

---

## 4. Backend

### 4.1 Request lifecycle: `POST /api/routes`

Entry point: `routing/api.py::create_routes` → `routing/services/plan.py::plan_trip`.

1. **Validation** (`RouteRequestSchema`, Pydantic): `origin`/`destination`
   non-empty, `departure_at` timezone-aware ISO datetime, `load_weight_lb > 0`.
   Ninja validation errors are normalized to `400 {"detail": ...}` by
   `config/api.py`.
2. **Geocoding** (`GraphHopperClient.geocode`): `GET /geocode?q=<text>&limit=1`
   → first hit's `point` → `(lng, lat)`. A miss raises `LocationNotFound`
   (→ 400, naming origin or destination).
3. **Directions** (`GraphHopperClient.directions`): one `POST /route` with
   `algorithm=alternative_route`, `alternative_route.max_paths=3`, full
   geometry (`points_encoded=false`) → up to three `RouteCandidate`s
   (`geometry`, `distance_mi`, `duration_min`).
4. **Per route** (`plan.py::_route_option`):
   - for each interval 10/25/50: `sample_checkpoints(...)` walks the geometry,
     then `OpenMeteoClient.samples_for(...)` fetches weather at every
     checkpoint's ETA hour, then `assess(weather, load_weight_lb)` classifies
     each checkpoint;
   - `summarize(sampling["10"], distance_mi)` produces `risk_miles` and
     `average_risk`.
5. **Recommendation** (`recommend(routes)`): ranks routes and builds the
   reason text.
6. **Forecast** (`build_forecast(...)` per route): samples the corridor every
   25 mi and emits hourly cells for hours 0–48.
7. **Response assembly**: UUID4 `request_id`, echoed input, routes, forecast.

### 4.2 HTTP API

All endpoints live under `/api/`; interactive OpenAPI docs at `/api/docs`.

#### `POST /api/routes`

Request:

```json
{
  "origin": "Chicago, IL",
  "destination": "Dallas, TX",
  "departure_at": "2026-12-16T08:00:00Z",
  "load_weight_lb": 38000
}
```

Responses: `200 RouteResponse` (see §6), `400 {"detail"}` for invalid input or
an unresolvable place, `502 {"detail"}` for upstream failures.

#### `GET /api/geocode?q=<text>&limit=5`

Type-ahead suggestions for the location inputs.

```json
[{ "label": "Chicago, Illinois, United States", "lng": -87.6244212, "lat": 41.8755616 }]
```

- `limit` is clamped to 1–5; empty `q` → 400.
- GraphHopper's geocoder is prefix-friendly, which suits autocomplete.
- Identical queries are cached for **1 hour** in Django's default cache to
  protect the GraphHopper free-plan quota.

#### `GET /api/health`

```json
{ "status": "ok" }
```

Liveness only: no database or third-party calls.

### 4.3 Domain services

#### 4.3.1 Checkpoint sampling (`services/sampling.py`)

- `points_at_miles(geometry, distance_mi, interval_mi)` walks the polyline:
  cumulative **haversine** distance between `[lng, lat]` points (earth radius
  3,958.8 mi), scaled so the geometry's length maps onto the provider-reported
  road distance. It interpolates `(mile, lng, lat)` at every interval mark
  strictly before the destination.
- `sample_checkpoints(...)` adds the ETA:
  `eta = departure + (mile / distance_mi) × duration_min`.
  This is a proportional estimate (the routing API gives a total duration, not
  per-segment times).
- Degenerate input (empty/single-point/zero-length geometry, zero distance or
  duration) returns `[]`; a non-positive interval raises `ValueError`.

#### 4.3.2 Weather (`clients/open_meteo.py`)

- `samples_for([(lng, lat, at), ...])` returns one `WeatherSample` per point.
- Requests `GET /v1/forecast` with comma-separated coordinates (chunks of 50),
  `hourly=wind_speed_10m,rain,showers,snowfall`,
  `wind_speed_unit=mph`, `precipitation_unit=inch`, `timezone=UTC`,
  `start_hour`/`end_hour` covering the requested window, `cell_selection=nearest`.
- Each ETA is floored to its UTC hour and matched against the hourly series.
- `rain_in_hr = rain + showers`; **snowfall is used as returned because
  `precipitation_unit=inch` already converts it** (verified live: 0.28 cm →
  0.11 in).
- Multi-coordinate responses are JSON lists in request order; single
  coordinates are objects. Results are cached per `(rounded coordinate, hour)`
  for the lifetime of the client instance (one request), so overlapping
  checkpoint/forecast calls reuse data.
- HTTP errors, error payloads, timeouts, invalid JSON and missing hours raise
  `UpstreamError`; naive datetimes raise `ValueError`.

#### 4.3.3 Risk engine (`services/risk.py`)

Per-checkpoint level is the **worst** of the three hazards, then load rules.

| Condition | Low | Moderate | High | Severe | No Travel |
| --- | --- | --- | --- | --- | --- |
| Wind (mph) | <25 | 25–34 | 35–44 | 45–54 | ≥55 |
| Rain (in/hr) | <0.10 | 0.10–0.25 | 0.25–0.50 | 0.50–1.00 | >1.00 |
| Snow (in/hr) | <0.5 | 0.5–1.0 | 1.0–2.0 | 2.0–3.0 | >3.0 |

Boundary convention (documented in the module): the **lower bound is
inclusive** for the overlapping table ranges, so 0.25 in/hr rain is High,
exactly 1.00 in/hr is Severe, exactly 3.0 in/hr snow is Severe, and 55 mph wind
is No Travel.

Load rules:

| Wind | Load | Result |
| --- | --- | --- |
| ≥55 mph | any | No Travel |
| 45–54 mph | >30,000 lb | No Travel |
| 35–44 mph | >40,000 lb | Severe |

Load rules **only escalate**. If rain or snow already produced No Travel, a
load rule never downgrades it. A human-readable `reason` names the dominant
hazard, or the load-specific cause when the load changed the outcome
(e.g. `Wind 48 mph with 38,000 lb load`).

#### 4.3.4 Summary (`services/summary.py`)

From the 10-mile checkpoint set:

- `risk_miles`: each checkpoint owns the road from the previous checkpoint to
  its own mile; the last also owns the tail to the destination, so the values
  sum to the route distance.
- `average_risk`: mean of per-checkpoint weights
  (`low 0`, `moderate 0.33`, `high 0.66`, `severe 1`, `no_travel 1`), rounded
  to 3 decimals.

#### 4.3.5 Recommendation (`services/recommendation.py`)

Ranking key, in order:

1. no-travel miles (added ahead of the PDF order; an undrivable route must
   never win),
2. severe miles,
3. high miles,
4. average risk,
5. travel time.

The reason text is tie-aware: when every route shares the same worst risk
level it says so (`All routes have the same worst weather risk (low); ...`),
when none has high-risk weather it says that instead, and otherwise it lists
the high/severe/no-travel miles. It never claims "fastest" because the winner
may have been chosen on average risk before time.

#### 4.3.6 Forecast grid (`services/forecast.py`)

For each route:

- corridor = origin + every 25-mi mark + destination,
- moments = corridor × hours 0–48 (49 hours), all fetched in one batched call,
- cell `intensity` = `max(wind/55, rain/1, snow/3)`, clamped to `[0.05, 1]` and
  rounded to 2 decimals (the floor keeps a clear corridor faintly visible),
- cell `risk` = `assess(weather, load_weight_lb).risk`.

Cells are hour-major. A ~968-mi route yields 40 corridor points × 49 h =
1,960 cells.

### 4.4 External integrations

**GraphHopper** (`https://graphhopper.com/api/1`, key in the query string)

- `GET /geocode` — forward geocoding; hits contain `name`, `state`, `country`,
  `point {lat, lng}`.
- `POST /route` — body includes `points` as `[[lng, lat], ...]`, `profile`,
  `algorithm=alternative_route`, `alternative_route.max_paths`, and response
  fields. Paths carry `distance` (m), `time` (ms), `points.coordinates`
  (`[lon, lat]`). The client converts to miles/minutes.
- Plan limits matter: the free plan allows 500 credits/day and only certain
  profiles (`car`, `bike`, `foot` on the current key; `truck` requires a paid
  plan). Alternatives returned 3 routes without `ch.disable` in live tests.

**Open-Meteo** (`https://api.open-meteo.com/v1`, no key)

- Hourly forecast variables are requested per coordinate; 16-day horizon.
- Free tier has per-minute and per-day limits; rapid repeated searches can
  return "Minutely API request limit exceeded" (mapped to 502).

### 4.5 Configuration

`backend/config/settings.py` loads `backend/.env` with django-environ
(process environment wins). See `backend/.env.example`.

| Variable | Purpose | Default |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Signing key (sessions, CSRF, tokens) | dev-only insecure fallback |
| `DJANGO_DEBUG` | Debug mode | `True` (dev) |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hostnames | `localhost,127.0.0.1` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins | Vite `localhost:5173` / `127.0.0.1:5173` |
| `GRAPHHOPPER_API_KEY` | GraphHopper key | empty (API returns 502) |
| `GRAPHHOPPER_BASE_URL` | API base | `https://graphhopper.com/api/1` |
| `GRAPHHOPPER_PROFILE` | Routing profile | `truck` (local `.env` uses `car`) |

`.env` syntax matters: django-environ rejects lines with spaces around `=`.

### 4.6 Error handling

| Source | Exception | HTTP |
| --- | --- | --- |
| Schema validation | Ninja `ValidationError` | 400 `{"detail"}` |
| Unknown origin/destination | `LocationNotFound` | 400 `{"detail"}` |
| GraphHopper/Open-Meteo failure, timeout, bad key | `UpstreamError` | 502 `{"detail"}` |

`config/api.py` owns the mappings; `routing/api.py` also returns explicit
`Status(400/502, ...)` where it catches them directly.

### 4.7 Tests

`backend/routing/tests/` — 103 tests, no network (clients faked/mocked).

| File | Tests | Covers |
| --- | --- | --- |
| `test_api.py` | 15 | endpoint contract, per-route forecast, health, geocode, CSRF, 400/502 paths |
| `test_graphhopper_client.py` | 12 | geocode/suggestions/directions mapping, units, errors |
| `test_open_meteo.py` | 16 | batching, units, hour flooring, cache, chunking, errors |
| `test_risk.py` | 14 | every threshold boundary, worst-of, load rules, no downgrade |
| `test_sampling.py` | 18 | mile-walker + checkpoint ETA interpolation |
| `test_summary.py` | 6 | risk-mile ownership/tail, average risk |
| `test_recommendation.py` | 13 | each tie-break, tie-aware reasons |
| `test_forecast.py` | 9 | grid shape, hours, corridor, intensity, risk |

Run with `uv run python manage.py test routing`.

### 4.8 Backend tooling

- **uv** manages dependencies (`uv sync`, `uv add`); `uv.lock` is committed.
- **Gunicorn** serves WSGI in the container: `config.wsgi:application` on
  `0.0.0.0:8000`, 2 workers, 60 s timeout.
- The `routing` app has no models, so `makemigrations --check` reports nothing
  and SQLite is only used by Django's built-in admin/auth apps.

---

## 5. Frontend

### 5.1 Stack

React 19.3, TypeScript 6.0, Vite 8.4, Chakra UI 3.38 (custom system),
Tailwind CSS 4.3 (global import only), TanStack Query 5.108, axios 1.22,
MapLibre GL 6.22 + `@vis.gl/react-maplibre` 8.1, Framer Motion 15,
react-router 8.5, next-themes 0.4. Package manager: **Bun**.

### 5.2 Structure

Single screen (`/`) inside `AppLayout` (header + map stage). The `routing`
feature owns components, hooks, API code, types, state and utilities; global
folders hold only shared code (`components/ui/` Chakra snippets, `config/`,
`layouts/`, `routes/`, `types/`, `utils/`).

### 5.3 Data flow and state

- `RouteResultsProvider` (React context) keeps the last `RouteRequest` and
  `RouteResponse` so the header form, map and panels share them.
- `useRoutes` is a TanStack `useMutation` over `fetchRoutes` (`POST /api/routes`).
- `useGeocodeSuggestions` is a TanStack `useQuery` over
  `fetchGeocodeSuggestions` (`GET /api/geocode`), debounced 300 ms, enabled from
  3 characters.
- `TripPlannerPage` derives the active route (`selectedRouteId` or the
  recommended one) and feeds its checkpoints and forecast cells to `RouteMap`.
- `QueryClientProvider` wraps the app in `App.tsx`.

### 5.4 Search and autocomplete

`TripSearchBar` is one pill with origin, swap, destination, a custom departure
picker, load weight and the search button. Origin and destination are
`LocationAutocomplete` instances:

- 300 ms debounce, minimum 3 characters, max 5 suggestions,
- ARIA combobox/listbox with ↑/↓/Enter/Escape and click-outside close,
- selecting writes the suggestion label into the field.

The request sends `departure_at` as a UTC ISO string (`Date.toISOString()`) and
a numeric `load_weight_lb`.

### 5.5 Map rendering (`RouteMap.tsx`)

- Four GeoJSON sources: `routes`, `checkpoints`, `waypoints`, `forecast`.
- Route layers: casing + colored line. Colors by index
  (teal `#2bb8ad`, blue `#4f8ff7`, violet `#a78bfa`); the selected route is
  drawn last (MapLibre draws in source order) at full opacity, others at 0.45.
- Checkpoints: risk-colored circles, hover enlargement, click → popup with
  mile, ETA, risk reason and weather values.
- Forecast: MapLibre `heatmap` layer weighted by `intensity`, filtered to the
  slider's hour.
- Camera: on mount, geolocate once (fallback: center of the USA); after each
  search, `fitBounds` to all routes; a "Fit routes" button re-frames.
- The MapLibre worker URL is bundled explicitly for Vite 8.

### 5.5.1 Route colors vs risk colors

Route palette (identity) and risk palette (weather) are deliberately disjoint:
low `#22c55e`, moderate `#eab308`, high `#f97316`, severe `#ef4444`, no-travel
`#7f1d1d`.

### 5.6 Panels and UX

Four closable floating panels (Recommendation, Routes & sampling,
Checkpoints, Forecast) over a full-bleed map. Panels are draggable by their
header with positions persisted per panel, and closed panels reappear as toggle
buttons in a single top-left row. A bottom-left control toggles the Routes /
Checkpoints / Heatmap map layers independently.

### 5.7 Theming

Semantic Chakra tokens in `src/config/theme.ts`: navy surfaces (`#0d1116`,
`#1c2227`), teal accents (`#5fdede`, `#2bb8ad`), `bg`, `bg.subtle`, `bg.panel`,
`fg`, `fg.muted`, `border`, `brand.*`. Dark mode is primary; light mode swaps
the values and the MapLibre base style (OpenFreeMap `dark` / `positron`).

### 5.8 Development

`frontend/.env.development` sets `VITE_API_URL=http://127.0.0.1:8000`, so
`bun run dev` talks to the local Django API. Vite inlines `VITE_*` variables at
build time; restart the dev server after changing env files. There is no mock
fallback: without `VITE_API_URL`, searching shows a configuration error.

---

## 6. API contract

Types live in `frontend/src/features/routing/types.ts`; Pydantic schemas in
`backend/routing/schemas.py`. Coordinate convention is **`[lng, lat]`**
(GeoJSON order) everywhere in JSON.

### 6.1 `RouteResponse`

| Field | Type | Notes |
| --- | --- | --- |
| `request_id` | string | UUID4, changes per request |
| `origin` / `destination` | `Waypoint` | `{label, lng, lat}`; label echoes the user input |
| `departure_at` | ISO datetime | Echoed from the request (UTC) |
| `load_weight_lb` | number | Echoed from the request |
| `recommended_route_id` | string | One of the route ids |
| `recommendation_reason` | string | Generated from the ranking |
| `routes` | `RouteOption[]` | 1–3 entries |
| `forecast` | `{routes: RouteForecast[]}` | One corridor forecast per route |

### 6.2 `RouteOption`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `route-a`, `route-b`, `route-c` |
| `label` | string | `Route A`, … |
| `summary` | `RouteSummary` | distance, duration, risk |
| `geometry` | `[number, number][]` | `[lng, lat]`, full detail |
| `sampling` | `Record<"10"\|"25"\|"50", Checkpoint[]>` | keys are strings in JSON |

### 6.3 `RouteSummary`

| Field | Type | Notes |
| --- | --- | --- |
| `distance_mi` | number | From the routing provider |
| `duration_min` | number | Rounded minutes |
| `average_risk` | number | 0–1 mean checkpoint score |
| `risk_miles` | `Record<RiskLevel, number>` | Sums to `distance_mi` |

### 6.4 `Checkpoint`

| Field | Type | Notes |
| --- | --- | --- |
| `mile` | number | Integer mile mark (< route distance) |
| `lng`, `lat` | number | Interpolated position |
| `eta` | ISO datetime | Proportional to distance |
| `weather` | `{wind_mph, rain_in_hr, snow_in_hr}` | Open-Meteo at the ETA hour |
| `risk` | `RiskLevel` | Thresholds + load rules |
| `reason` | string | Dominant hazard or load escalation |

### 6.5 `ForecastCell` / `RouteForecast`

| Field | Type | Notes |
| --- | --- | --- |
| `route_id` | string | Which route's corridor |
| `cells[].hour` | number | 0–48 relative to departure |
| `cells[].lng`, `lat` | number | Corridor position |
| `cells[].intensity` | number | 0–1 heatmap weight |
| `cells[].risk` | `RiskLevel` | Same risk engine |

### 6.6 Enums and units

- `RiskLevel = low | moderate | high | severe | no_travel`.
- Wind mph, rain in/hr, snow in/hr, distance miles, duration minutes.
- Timestamps ISO-8601 UTC (`Z` or `+00:00`).

---

## 7. Running locally

Prerequisites: Python 3.12 + uv, Bun, a GraphHopper API key.

Backend:

```bash
cd backend
uv sync
cp .env.example .env        # set GRAPHHOPPER_API_KEY (no spaces around =)
uv run python manage.py migrate
uv run python manage.py runserver   # http://127.0.0.1:8000
```

Frontend:

```bash
cd frontend
bun install
bun run dev                # http://localhost:5173
```

If the Vite server runs on a different port, add that origin to
`CORS_ALLOWED_ORIGINS` on the backend.

---

## 8. Testing and validation

Backend:

```bash
cd backend
uv run python manage.py check
uv run python manage.py makemigrations --check
uv run python manage.py test routing        # 103 tests
```

Frontend:

```bash
cd frontend
bun run lint
bun run build                              # tsc -b && vite build
```

There is no frontend test framework; UI behavior was verified manually with
Playwright (search, autocomplete, route selection, forecast slider).

---

## 9. Deployment

### 9.1 Backend container

`backend/Dockerfile`:

- `python:3.12-slim`, uv 0.12.2 copied from the official image,
- dependency layer from `pyproject.toml`/`uv.lock` (`uv sync --frozen --no-dev`),
- explicit copies of `manage.py`, `config/`, `routing/` (no `.env`, no DB),
- non-root `appuser` (uid 10001),
- gunicorn on port 8000 (2 workers, 60 s timeout).

`backend/.dockerignore` excludes `.env*`, `.venv/`, `db.sqlite3`, caches, `.git/`.

### 9.2 Google Cloud Run

`.github/workflows/deploy-backend.yml` runs on pushes to `main` touching
`backend/**` (or manually):

1. authenticate with `GCP_CREDENTIALS`,
2. `gcloud builds submit` the backend image to Artifact Registry
   (`asia-south2-docker.pkg.dev/my-backends-459605/weather-truck-repo/backend`),
3. `gcloud run deploy` to Cloud Run in `asia-south2`, port 8000,
   unauthenticated access, 0–20 instances,
4. runtime config from Cloud Run env vars plus Secret Manager:
   `DJANGO_SECRET_KEY` ← `django-secret-key`,
   `GRAPHHOPPER_API_KEY` ← `graphhopper-api-key`,
   plus `DJANGO_DEBUG=False`, `DJANGO_ALLOWED_HOSTS=.run.app`,
   `CORS_ALLOWED_ORIGINS=<Vercel origin>`, `GRAPHHOPPER_PROFILE=car`.

Prerequisites: Artifact Registry repository, Secret Manager secrets with
accessor permission for the Cloud Run service account, and a GitHub Actions
variable `FRONTEND_ORIGIN`.

### 9.3 Vercel frontend

Static build (`bun run build` → `dist/`). Required project env var:
`VITE_API_URL=https://<cloud-run-url>` (build-time; redeploy after changes).
The backend's `CORS_ALLOWED_ORIGINS` must contain the exact Vercel origin, and
`DJANGO_ALLOWED_HOSTS` must contain the Cloud Run hostname.

---

## 10. Known limitations and future work

- **Truck profile:** the current GraphHopper key only allows `car`/`bike`/`foot`;
  `GRAPHHOPPER_PROFILE=car` locally. True HGV routing needs a paid plan
  (`GRAPHHOPPER_PROFILE=truck`, no code change). The app's load rules still
  model truck risk from weather.
- **Payload size:** the Chicago→Dallas response is ~1.1 MB (full-detail
  geometries + 3 forecasts) and takes ~6 s. Options: simplify geometry,
  compress, or stream/progress.
- **No persistence:** no saved searches, accounts or history (SQLite is unused
  by the API).
- **No frontend tests:** only ESLint and the TypeScript build gate the UI.
- **Hourly weather resolution:** checkpoint ETA is matched to the containing
  hour, not interpolated.
- **Proportional ETAs:** checkpoint times scale the total route duration rather
    than summing per-segment times.
- **Heatmap approximation:** 25-mi corridor spacing and a hazard-normalized
  intensity, not a gridded meteorological field.
- **Admin static files:** no `collectstatic`/WhiteNoise, so Django admin is
  unstyled in production.
- **Open-Meteo free limits:** rapid repeated searches can 502 on the minutely
  limit; server-side caching across requests would help.

---

## 11. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Browser: CORS preflight fails | Origin missing from `CORS_ALLOWED_ORIGINS` (exact scheme+host, no trailing slash); restart/redeploy after changing it |
| `403` from Cloud Run before Django sees it | Service not publicly invokable; add `allUsers` → `roles/run.invoker` |
| `400 DisallowedHost` | Add the hostname to `DJANGO_ALLOWED_HOSTS` |
| `502 GraphHopper request failed` | Invalid/missing key, unsupported profile (`truck` on the free plan), or quota exhausted |
| `502 Open-Meteo ... Minutely API request limit exceeded` | Wait a minute; reduce searches or add caching |
| Env var ignored | `.env` line has spaces around `=`; or Vite needs a restart (env is read at startup) |
| Container serves nothing on Cloud Run | `--port` must match gunicorn's bind (8000) |
| Map icons missing (`circle-11`) | Base-style sprite gap in OpenFreeMap; harmless |

---

## 12. Glossary

- **Checkpoint** — a point every N miles along a route with an ETA and weather.
- **Corridor** — the set of points sampled along a route for the heatmap.
- **ETA** — estimated time of arrival at a checkpoint.
- **HGV** — heavy goods vehicle (truck).
- **Risk level** — `low`, `moderate`, `high`, `severe`, `no_travel`.
- **Risk miles** — miles of a route attributed to each risk level.
- **Slice** — an increment of the assessment implementation.
