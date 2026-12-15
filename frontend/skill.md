---
name: frontend-context
description: >
  Exhaustive reference for the Weather-Aware-Truck-Routing frontend. Use this whenever you
  work in the `frontend/` directory — adding components, pages, features, routing, API/query
  code, styling, configuration, tests, or tooling — or whenever you need to know the
  frontend's exact current state, toolchain, conventions, and known gaps. This document
  records what actually exists (verified from source) and clearly labels anything that is
  only inferred intent.
---

# Frontend Context — Weather-Aware Truck Routing

> **Purpose.** Single source of truth for an AI agent working on this frontend. Read this
> before changing anything. Everything below was verified by reading the actual files.
> Anything speculative is explicitly marked **INFERRED** or **NOT YET IMPLEMENTED**. Do not
> assume features exist just because a section describes them as a future direction.

---

## Governing rules (canonical source: `frontend/rules.md`)

**All work in this frontend must follow `rules.md` (repo-wide baseline) and
`frontend/rules.md` (frontend-specific detail).** Those files are authoritative; this
section is only a summary. In short:

- **YAGNI** — build only what is needed now; no speculative features, libraries, or abstractions.
- **Living documentation** — update this `skill.md` in the **same change** whenever anything is added or updated; it must always reflect current reality.
- **Feature-module structure** — `src/features/<feature>/` owns everything about a feature (components, hooks, API/query code, types, feature utilities, state). Global folders (`components/`, `config/`, `layouts/`, `routes/`, `types/`, `utils/`) hold only genuinely shared code.
- **Reusable components** — reuse and extend existing components/hooks before creating new ones; extract shared code on real reuse, not hypothetical needs (YAGNI still applies).
- **Bun only** — use `bun install` / `bun run ...`; `bun.lock` is the lockfile of record (see `frontend/rules.md` rule 5).

---

## 1. Project Overview

- **Repository / product name:** `Weather-Aware-Truck-Routing`.
- **Frontend:** Vite + React 19 + TypeScript SPA in `frontend/`.
- **Maturity:** **working frontend implementation** driven by `fs-assessment-spotter.pdf`
  (spec read via `pdftotext`; see §10). The user asked to focus on the frontend only.
- **What exists now:**
  - Single screen (`/`, Google-Maps style): a branding-free header search bar with all trip
    fields inline (origin ⇄ destination, departure, load weight, Search — no dropdown); the
    map is always mounted and route panels appear after searching.
  - A route-planning API client calling the Django backend, which returns 3 routes, all
    10/25/50-mile checkpoint sets, weather/risk per checkpoint, recommendation, and hourly
    forecast cells for 0–48 h.
  - Route cards, recommendation banner, sampling-interval toggle, checkpoint list, MapLibre
    map with 3 route lines, risk-colored checkpoints, waypoints and a forecast heatmap
    filtered by an hour slider (shown as floating panels once results exist).
- **Relationship to backend:** the API contract is **locked and approved by the user** (§8).
  The Django backend now implements `POST /api/routes` (GraphHopper geocoding +
  up to 3 real routes, 10/25/50-mi checkpoints with weather risk, summaries, the
  PDF recommendation and the 0–48 h forecast heatmap). CORS is enabled
  for the Vite origin. `bun run dev` uses the backend via the committed
  `frontend/.env.development`; there is no mock fallback anymore — when `VITE_API_URL`
  is unset, searching shows a configuration error toast. Verified end-to-end against
  the live backend.

---

## 2. Tech Stack & Toolchain

| Concern | Choice | Evidence / version |
| --- | --- | --- |
| Language | **TypeScript 6.0.3** | `typescript: ~6.0.3` (dev dep) |
| Runtime / UI lib | **React 19.3.1**, `react-dom` 19.3.1 | `package.json` |
| Build tool / dev server | **Vite 8.4.2** | `vite`, `@vitejs/plugin-react` 6.3.0 |
| Styling | **Tailwind CSS 4.3.5** (`@tailwindcss/vite`), imported in `src/index.css`; app-shell rules in `src/App.css` | `@import "tailwindcss";` |
| Component library | **Chakra UI 3.38.0** (+ `@emotion/react` 11.14.0) via a custom system (`createSystem(defaultConfig, config)`) | `src/config/theme.ts`, `src/components/ui/provider.tsx` |
| Animation | **Framer Motion 15.0.2** (`motion.create`, `AnimatePresence`) | `FloatingPanel.tsx`, `TripPlannerPage.tsx` |
| Theming | **next-themes 0.4.6**, class-based dark mode (dark is the default); Spotter-inspired navy/teal semantic tokens; `ColorModeButton` in the header | `src/config/theme.ts`, `src/components/ui/use-color-mode.ts` |
| Map rendering | **MapLibre GL JS 6.22.0** + **@vis.gl/react-maplibre 8.1.3** (declarative `<Map>/<Source>/<Layer>/<Popup>`) | `src/features/routing/components/RouteMap.tsx` |
| Base map tiles | **OpenFreeMap** public instance — `positron` (light) / `dark` (dark), free, no API key | `src/config/app.ts` |
| Routing | **react-router 8.5.4** (`createBrowserRouter`; `RouterProvider` from `react-router/dom`) | `src/routes/index.ts`, `src/App.tsx` |
| Server state / data fetching | **TanStack Query 5.108.7** — `QueryClientProvider`, `useMutation` (routes) and `useQuery` (geocode suggestions) | `src/App.tsx`, `src/features/routing/{api,hooks}/` |
| HTTP client | **axios 1.22.0** — used by the feature API client | `src/features/routing/api/client.ts` |
| GeoJSON types | `@types/geojson` 7946.0.16 (dev) | `package.json` |
| Icons | `lucide-react` 1.91.0 (installed, unused), `react-icons` 5.7.0 (used in color-mode snippet) | `package.json` |
| Linting | ESLint 10.15.0 flat config + `typescript-eslint` 8.73.0, react-hooks 7.1.1, react-refresh 0.5.8 | `eslint.config.js` |
| Package manager / lockfile | **Bun** (`bun.lock`) — never npm/yarn/pnpm | `frontend/bun.lock` |
| Testing | **None** — no test framework or test files | — |

---

## 3. Directory & File Map

All paths are relative to the repository root.

```
frontend/
├── .gitignore
├── README.md                # stock Vite template README (still unmodified)
├── bun.lock                 # Bun lockfile (regenerate with `bun install`)
├── eslint.config.js
├── index.html               # title: "Weather-Aware Truck Routing"
├── package.json
├── public/{favicon.svg,icons.svg}
├── tsconfig.json            # project references only
├── tsconfig.app.json        # strict options + `@/* → ./src/*` alias
├── tsconfig.node.json
├── vite.config.ts           # react() + tailwindcss(), tsconfigPaths: true
└── src/
    ├── main.tsx             # StrictMode > Chakra Provider > App; imports MapLibre CSS
    ├── App.tsx              # QueryClientProvider > RouteResultsProvider > Toaster + RouterProvider
    ├── index.css            # Tailwind import + html/body/#root height reset
    ├── App.css              # app shell, full-bleed map stage, floating panels, no-scrollbar utility
    ├── components/          # genuinely global/shared components
    │   └── ui/
    │       ├── color-mode.tsx    # components: ColorModeProvider, ColorModeButton, Light/Dark
    │       ├── use-color-mode.ts # hooks/types: useColorMode, useColorModeValue, ColorMode
    │       ├── provider.tsx      # ChakraProvider + ColorModeProvider
    │       ├── toaster.tsx       # <Toaster/> renderer only
    │       ├── toast-instance.ts # toaster instance (createToaster)
    │       └── tooltip.tsx       # reusable Tooltip wrapper (unused)
    ├── config/
    │   ├── app.ts            # API_BASE_URL, MAP_STYLES (light/dark), SAMPLE_INTERVALS, FORECAST_MAX_HOUR
    │   └── theme.ts          # custom Chakra system: Spotter navy/teal semantic tokens
    ├── types/
    │   └── geo.ts            # global LngLat, Bounds types
    ├── utils/
    │   └── error.ts          # global getErrorMessage()
    ├── layouts/
    │   └── AppLayout.tsx     # header (TripSearchBar + ColorModeButton, no branding) + <Outlet/>
    ├── routes/
    │   └── index.ts          # createBrowserRouter route table (no JSX): single index route
    └── features/
        └── routing/          # the entire routing feature is co-located here
            ├── types.ts      # LOCKED API contract types (see §8)
            ├── api/
            │   ├── client.ts    # axios client + fetchRoutes() + fetchGeocodeSuggestions()
            │   └── useRoutes.ts # useMutation hook
            ├── hooks/
            │   ├── useDebouncedValue.ts    # generic debounce
            │   └── useGeocodeSuggestions.ts # debounced TanStack Query for /api/geocode
            ├── state/
            │   ├── routeResultsContext.ts  # context + useRouteResults()
            │   └── RouteResultsProvider.tsx
            ├── utils/
            │   └── format.ts   # feature-specific risk colors/labels, ETA/duration formatting
            └── components/
                ├── TripPlannerPage.tsx  # single-screen map page (panels appear after search)
                ├── TripSearchBar.tsx    # header search pill: locations + departure + load + search
                ├── LocationAutocomplete.tsx # reusable type-ahead location input (origin/destination)
                ├── FloatingPanel.tsx    # reusable animated, draggable closable overlay panel
                ├── MapLayerControl.tsx  # grouped Routes/Checkpoints/Heatmap switches
                ├── RouteCard.tsx
                ├── CheckpointList.tsx
                ├── ForecastSlider.tsx
                └── RouteMap.tsx
```

> **Structure rationale (user-directed):** global components/config/layouts/routes/types/utils
> live at `src/` root; the `routing` feature remains self-contained under
> `src/features/routing/`, including its own `utils/` and `state/`. Only genuinely shared
> code goes into the global folders. The route table is a `.ts` file using `createElement`
> so `react-refresh/only-export-components` stays satisfied.

### File-by-file responsibilities

- **`src/main.tsx`** — mounts `<App/>` in `<StrictMode>` and Chakra `<Provider>`; imports
  `maplibre-gl/dist/maplibre-gl.css`, `index.css`, `App.css`.
- **`src/App.tsx`** — creates one `QueryClient` outside the tree; composes
  `QueryClientProvider → RouteResultsProvider → Toaster + RouterProvider`.
- **`src/config/app.ts`** — `API_BASE_URL` from `import.meta.env.VITE_API_URL` (empty when
  unset ⇒ search shows a configuration error); `MAP_STYLES` (`positron` light / `dark` dark);
  `SAMPLE_INTERVALS = [10,25,50]`; `FORECAST_MAX_HOUR = 48`; `DEFAULT_LOAD_WEIGHT_LB = 38000`.
- **`src/config/theme.ts`** — the custom Chakra system. Spotter-inspired palette
  (navy `#0d1116`/`#1c2227`/`#282b33`, teal `#043344`, accent `#5fdede`/`#40e0d0`) mapped onto
  semantic tokens (`bg`, `bg.subtle`, `bg.muted`, `bg.panel`, `fg`, `fg.muted`, `border`,
  `border.subtle`, `brand.*`) with distinct `_light`/`_dark` values. Dark is the primary mode.
  Consume via tokens (`bg="bg.panel"`, `colorPalette="brand"`) — do not hardcode hex in UI code.
- **`src/routes/index.ts`** — `createBrowserRouter` with `AppLayout` as the parent and a
  single `index` route (`TripPlannerPage`); `*` redirects to `/`. There is no separate form
  or results screen (single-screen app).
- **`src/layouts/AppLayout.tsx`** — header with the feature's `TripSearchBar` and
  `ColorModeButton` (no branding text); `<Outlet/>` in main.
- **`src/features/routing/types.ts`** — `RouteRequest`, `RouteResponse`, `RouteOption`,
  `Checkpoint`, `ForecastCell`, `RiskLevel`, `Waypoint`, `WeatherSample`, `RouteSummary`.
- **`src/features/routing/api/client.ts`** — `fetchRoutes()`: throws
  `Backend URL is not configured` when `API_BASE_URL` is empty (surfaced as an error
  toast by `TripSearchBar`); otherwise `POST /api/routes` through axios.
- **`src/features/routing/api/useRoutes.ts`** — `useMutation({ mutationFn: fetchRoutes })`.
- **`src/features/routing/hooks/useDebouncedValue.ts`** — generic debounce (300 ms default).
- **`src/features/routing/hooks/useGeocodeSuggestions.ts`** — debounced TanStack `useQuery`
  over `fetchGeocodeSuggestions`, enabled from 3 characters and only while the input is open.
- **`src/features/routing/components/LocationAutocomplete.tsx`** — reusable borderless
  location input with a type-ahead dropdown (ARIA combobox/listbox, ↑/↓/Enter/Escape,
  click-outside close). Used for both Origin and Destination; selecting writes the label.
- **`src/features/routing/state/*`** — in-memory last request/response shared across routes.
- **`src/features/routing/utils/format.ts`** — `RISK_COLORS`, `RISK_LABELS`,
  `formatDuration()`, `formatEta()`.
- **`src/features/routing/components/TripSearchBar.tsx`** — the header search UI (Google-Maps
  style, all fields always visible inline — no dropdown): one pill containing Origin ⇄
  Destination (both `LocationAutocomplete`), a custom Departure picker button, and Load
  (plain number input with an `lb`
  `InputGroup` suffix — no stepper), each `flex="1"` at equal width with borderless inputs
  in a wide (`max-w: 72rem`) pill; text centering is enforced by
  `.trip-search-pill input { text-align: center !important; }` in `App.css` because the
  `textAlign` style prop alone can lose to the Chakra input recipe in some browsers. The
  departure control is a centered text button (formatted via `formatEta`, placeholder
  "Departure time" when unset) opening a small popover with native date/time draft inputs
  and Apply/Cancel — native `datetime-local` cannot be used here because its shadow segments
  ignore both `text-align` and `placeholder`. A round brand Search button sits at the pill's
  right end, all in one wrapping `<form>`
  (`.trip-search-bar`). Validates all fields, toasts errors, runs the mutation and stores
  results. The wrapper remounts the inner form keyed by `response.request_id` after each
  search to sync fields.
- **`src/features/routing/components/TripPlannerPage.tsx`** — the single screen: full-bleed
  map always mounted (base map before any search; on load the camera flies to the user's
  geolocation or falls back to the center of the USA, and on search it flies to the routes). Once results exist it shows four closable floating panels (recommendation,
  routes + sampling, checkpoints, forecast slider) inside one `AnimatePresence`, the
  single-line top-left toggle row (also animated) to reopen closed panels, the map-layer
  control, and the risk/heatmap legend under the forecast slider. Owns `visibleLayers`,
  panel offsets, and active-panel state. There is no "New search" reset — edit via the header.
- **`src/features/routing/components/FloatingPanel.tsx`** — reusable map-style overlay: title,
  close button, position class (`top-left`, `top-center`, `right`, `bottom-center`) and a
  scrollable body using the shared `no-scrollbar` utility. The outer element carries the CSS
  position plus a persisted drag offset (`transform`), captured once on mount; the inner element
  is `motion.create(Box)` with direction-aware enter (`initial`/`animate`, 180 ms ease-out),
  opacity/scale exit, and dragging: `drag` + `useDragControls()` with `dragListener={false}`
  (drag starts only from the header via `onPointerDown`), `dragConstraints` = the map stage,
  `dragElastic={0.15}`, `dragMomentum={false}`. The settled motion values (`x`/`y` via
  `useMotionValue`, reported after a 150 ms debounce once dragging has occurred — never raw
  pointer deltas, which would reopen off-screen after an extreme drag) are stored per panel
  by `TripPlannerPage` so close/reopen restores the position; the header also brings the
  panel to front (`active` → z-index 30). Do not put `x/y` in `exit` —
  it would snap a dragged panel home while fading.
- **`src/features/routing/components/MapLayerControl.tsx`** — grouped bottom-left switches for
  the Routes / Checkpoints / Heatmap map layers (with On/Off indicators). Distinct from the
  panel open/close toggles; `TripPlannerPage` owns the visibility state.
- **`src/features/routing/components/RouteMap.tsx`** — declarative MapLibre map. Base style
  follows color mode (`positron`/`dark`); GeoJSON sources for routes (casing + line, selected
  teal, recommended thicker), checkpoints (risk-colored circles, hover enlarges, click → popup
  with ETA/weather/reason), waypoints (circle + label), forecast cells (heatmap filtered by
  `hour`). Layers render conditionally from `visibleLayers`. Camera flights (children using
  `useMap()`, 1.6s, no `essential` flag so reduced-motion is respected): `InitialLocationFly`
  requests geolocation once on mount and flies to the user (zoom 6), falling back silently to
  the center of the USA (`[-100, 40]`, zoom 3) when unavailable/denied — skipped if routes
  already exist; `SearchFly` animates `fitBounds` to the routes whenever `flySignal` (the
  response `request_id` from `TripPlannerPage`) changes. The "Fit routes" button (bottom-right
  on desktop) re-frames instantly-ish (600ms) via the `MapRef`. Waypoint labels must set `text-font: ['Noto Sans Regular']` — the default font
  404s on OpenFreeMap. `workerUrl` from
  `maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url` is passed to `<Map workerUrl=...>`.
- **`src/features/routing/components/ForecastSlider.tsx`** — Chakra `Slider.Root` 0–48 h,
  shows `+Nh from departure`.
- **`src/components/ui/color-mode.tsx` / `use-color-mode.ts` / `toaster.tsx` /
  `toast-instance.ts`** — generated Chakra snippets were split so each `.tsx` exports only
  components; this fixes pre-existing `react-refresh/only-export-components` and
  `no-empty-object-type` lint errors without disabling rules.

---

## 4. How to Run

```bash
cd frontend

bun install          # sync deps from bun.lock
bun run dev          # http://localhost:5173/ (real backend via .env.development)
bun run build        # tsc -b && vite build → dist/
bun run preview      # serve the production build
bun run lint         # eslint .
```

- **Backend in dev:** `frontend/.env.development` (committed) sets
  `VITE_API_URL=http://127.0.0.1:8000`, so `bun run dev` calls the Django API at
  `/api/routes` (CORS allows `http://localhost:5173`). Restart the dev server after
  changing env files. There is no mock fallback: without `VITE_API_URL`, searching shows
  a "Backend URL is not configured" error toast.
- Vite dev server defaults to port 5173. No dev proxy is configured.
- `bun run build` type-checks first; strict TS errors fail the build.
- `bun run lint` currently passes (after the Chakra snippet split).
- Build emits a Vite chunk-size warning (MapLibre is large); it is informational only.

---

## 5. Config Deep Dive

- **`vite.config.ts`** — `react()` + `tailwindcss()`; `resolve.tsconfigPaths: true` resolves
  `@/*`. No proxy, no custom server config.
- **`tsconfig.app.json`** — `target ESNext`, `moduleResolution Bundler`, `jsx react-jsx`,
  `types: ["vite/client"]` (needed for `?worker&url`), `noEmit`, `verbatimModuleSyntax`,
  `erasableSyntaxOnly`, `noUnusedLocals/Parameters`, `@/* → ./src/*`.
- **`eslint.config.js`** — flat config, ignores `dist`, recommended presets for JS/TS/
  react-hooks/react-refresh (vite). No type-aware linting.
- **Map worker** — MapLibre 6 with Vite 8 needs a bundled worker:
  `import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'` then
  `<Map workerUrl={workerUrl} mapLib={maplibregl} ...>`. The wrapper calls
  `mapLib.setWorkerUrl(workerUrl)` internally; do not add a second global call.

---

## 6. Installed but Unused / Not Yet Wired

- **`lucide-react`** — installed, unused.
- **`Tooltip`** (`src/components/ui/tooltip.tsx`) — defined, unused.
- **`useColorModeValue`, `LightMode`, `DarkMode`** — available for reuse.
- **Tests / CI** — none.

---

## 7. UI Behaviour & Conventions

- Risk colors: low `#22c55e`, moderate `#eab308`, high `#f97316`, severe `#ef4444`,
  no-travel `#7f1d1d` (`features/routing/utils/format.ts`).
- Route colors (by route index, `ROUTE_COLORS`/`routeColor()` in the same file):
  teal `#2bb8ad`, blue `#4f8ff7`, violet `#a78bfa` — deliberately outside the risk
  palette. Route cards show a matching dot. In `RouteMap`, features are sorted
  unselected → recommended → selected so the active route draws last (on top);
  selected opacity 1, others 0.45.
- Route cards only claim weather safety when checkpoints exist: with an empty
  10-mile sampling set (routes under 10 mi) they show a neutral
  **"No checkpoints (route under 10 mi)"** badge and `avg risk —`; otherwise
  they show **"No high-risk weather"** or per-level high/severe/no-travel badges.
- Origin/destination autocomplete: typing ≥3 characters shows up to 5 GraphHopper
  suggestions (300 ms debounce, cached server-side); ↑/↓/Enter/Escape and click work,
  and selecting fills the input with the suggestion label.
- All three sampling intervals are generated together; buttons toggle which checkpoint set
  is shown on the map and in the list. A small table shows checkpoint counts for all three.
- The heatmap uses MapLibre's `heatmap` layer with `heatmap-weight: ['get','intensity']` and a
  `filter` on the selected hour; moving the slider shows departure + selected hour weather.
  Cells come from `forecast.routes` for the **currently selected route**, so switching
  cards switches the heatmap corridor.
- Recommendation is supplied by the API (`recommended_route_id`, `recommendation_reason`);
  the frontend does not recompute risk (backend owns the rules).
- **Google-Maps-style overlays (user-directed):** the planner page is a full-bleed map; all
  UI is in four closable floating panels. Closed panels reappear as labeled toggle buttons
  in a single **top-left row** (never wraps; the row scrolls horizontally with hidden
  scrollbars on narrow screens), above the routes panel. Panels are positioned by
  `floating-panel--*` classes in `App.css`. Centered panels use `left: 0; right: 0;
  margin-inline: auto` (not `translateX(-50%)`) so Framer Motion owns the transform. Panels are
  **draggable by their header** (grab cursor, constrained to the map stage); positions persist
  per panel across close/reopen for the lifetime of the planner page, and the dragged panel
  comes to the front. The Map layers control and Fit button are intentionally not draggable.
  Locations, departure time, and load weight can be changed in place from the header search
  bar (all fields always visible inline); geometry and labels come from the backend
  response. The app is single-screen: the map is
  always mounted and panels only appear once results exist.
- **Framer Motion:** panels fade/slide/scale in and out via `AnimatePresence` (stable keys per
  panel); toggle buttons fade/slide in on close and have hover/tap scale feedback. Keep
  `initial`/`animate`/`exit` on `FloatingPanel` so exit animations run.
- **Theme-aware toggle buttons:** the top-left reopen buttons (single nowrap row,
  `.panel-toggles` in `App.css`, capped at stage width with `overflow-x: auto`) use Chakra semantic tokens
  (`bg="bg.panel"`, `color="fg"`, `borderColor="border"`, `boxShadow="sm"`, `_hover` →
  `bg.subtle`) so they match the floating panels and follow light/dark mode automatically.
  Avoid fixed color palettes (e.g. `colorPalette="gray"`) here — they do not track the theme.
- **Spotter theme (whole frontend):** dark mode is primary (navy `#0d1116` surfaces, teal
  `#5fdede` accent, dark map tiles); light mode keeps the same accent on white with positron
  tiles. All surfaces use the semantic tokens from `src/config/theme.ts` (`bg.panel`, `fg`,
  `border`, `brand.*`) so the header toggle restyles everything — including the map style —
  automatically. The request card is a plain `<form>`, themed via `--chakra-colors-*` vars
  in `App.css`.
- **Map layer control:** the bottom-left "Map layers" control toggles Routes / Checkpoints /
  Heatmap independently of the floating panels. The checkpoints panel body is height-capped
  (`max-height: min(52vh, 30rem)`) so it never collides with the bottom forecast panel.
- **Legend:** risk dots + a heatmap-intensity gradient render under the forecast slider.
- **Hidden scrollbars:** every scrollable panel body uses `.no-scrollbar`
  (`scrollbar-width: none`, `-ms-overflow-style: none`, `::-webkit-scrollbar { display: none }`).
  Scrolling still works with wheel/touch; there is intentionally no visible scrollbar.
- Styling: Chakra for UI chrome, Tailwind only as a global import, `App.css` for layout.
- Follow feature-module boundaries: new route-related code goes in
  `src/features/routing/`; only truly shared code goes in the global folders.
- Use `@/` imports; keep `import type` for types and avoid unused symbols.

---

## 8. API Contract (LOCKED — approved by the user)

`POST /api/routes` · `Content-Type: application/json` · no auth.

Request:

```json
{
  "origin": "Chicago, IL",
  "destination": "Dallas, TX",
  "departure_at": "2026-12-16T08:00:00Z",
  "load_weight_lb": 38000
}
```

Response (abridged; full shapes in `src/features/routing/types.ts`):

```json
{
  "request_id": "…",
  "origin": { "label": "Chicago, IL", "lng": -87.6298, "lat": 41.8781 },
  "destination": { "label": "Dallas, TX", "lng": -96.797, "lat": 32.7767 },
  "departure_at": "2026-12-16T08:00:00Z",
  "load_weight_lb": 38000,
  "recommended_route_id": "route-b",
  "recommendation_reason": "…",
  "routes": [
    {
      "id": "route-a",
      "label": "Route A — via I-55",
      "summary": {
        "distance_mi": 905,
        "duration_min": 870,
        "average_risk": 0.34,
        "risk_miles": { "low": 700, "moderate": 163, "high": 42, "severe": 0, "no_travel": 0 }
      },
      "geometry": [[-87.6298, 41.8781], [-88.2, 40.9]],
      "sampling": {
        "10": [
          {
            "mile": 10, "lng": -87.74, "lat": 41.8,
            "eta": "2026-12-16T08:12:00Z",
            "weather": { "wind_mph": 28, "rain_in_hr": 0.05, "snow_in_hr": 0 },
            "risk": "moderate", "reason": "Wind 28 mph"
          }
        ],
        "25": [],
        "50": []
      }
    }
  ],
  "forecast": {
    "routes": [
      {
        "route_id": "route-a",
        "cells": [
          { "hour": 0, "lng": -88.1, "lat": 40.9, "intensity": 0.42, "risk": "moderate" }
        ]
      }
    ]
  }
}
```

- Coordinates are `[lng, lat]` (GeoJSON order). `risk` ∈ `low|moderate|high|severe|no_travel`.
  `intensity` is 0–1 and drives the heatmap. Hours are 0–48 via `forecast.routes[].cells`
  (one corridor forecast per route; the UI shows the selected route's).
- **Backend status:** implemented in Django Ninja (`backend/routing/`: geocoding,
  3 routes, checkpoint sampling, Open-Meteo weather, risk rules, summaries, the
  PDF recommendation and the 0–48 h forecast heatmap). CORS allows `http://localhost:5173`.
  Origin/destination suggestions come from `GET /api/geocode`.
  `frontend/.env.development` sets `VITE_API_URL=http://127.0.0.1:8000` for dev; there is
  no mock fallback anymore.

---

## 9. Conventions, Gotchas & Risks

1. **React Router v8** — `createBrowserRouter` comes from `react-router`; `RouterProvider`
   must be imported from `react-router/dom` (not `react-router-dom`).
2. **MapLibre worker URL** — required for Vite 8; see §5. Omitting it breaks map rendering.
3. **Chakra snippets are no longer all generated verbatim** — they were minimally split to
   satisfy ESLint; keep exports in `color-mode.tsx`/`toaster.tsx` component-only.
4. **Strict TypeScript** — unused imports/vars/params fail `bun run build`; use `import type`.
5. **Two styling systems** — Chakra + Tailwind coexist; be deliberate, reuse primitives.
6. **Backend required** — there is no mock fallback: without `VITE_API_URL` the app shows
   a configuration error toast on search, and the Django API must be running at the
   configured URL for results.
7. **No tests or CI** — nothing enforces correctness beyond lint/build; add tests as features land.
8. **Bundle size** — Vite warns about a >500 kB chunk (MapLibre). Acceptable for now; consider
   lazy-loading `TripPlannerPage` if it becomes a problem.

---

## 10. Spec & Repo Context

- `fs-assessment-spotter.pdf` (untracked at repo root) was read with `pdftotext`. It specifies:
  user inputs (origin/destination, departure date/time, load weight); 3 route options;
  weather sampling at 10/25/50 miles using ETA at checkpoints; risk thresholds for wind,
  rain and snow plus load rules; recommendation priority (fewest severe miles → fewest high
  miles → lowest average risk → shortest time); map display of routes/checkpoints/risks/ETAs;
  and a corridor weather heatmap with a 0–48 hour forecast slider.
- Evaluation in the PDF: 40% routes/weather/risk/recommendation logic, 40% UI/map/heatmap,
  15% code quality, 5% docs/walkthrough. Backend routing/weather/risk/recommendation
  and the forecast heatmap are implemented and verified; the hosted app and Loom
  are not yet done.
- Git history (most recent first): `f4ff9b9` (frontend scaffold), `dba5c0a` (backend scaffold),
  `7cb2ae7` (initial commit).
- Root `.gitignore` ignores only `opencode.json`; `frontend/.gitignore` ignores `node_modules`,
  `dist`, `*.local`, logs and editor files.

---

## 11. Agent Checklist — Before You Code

- [ ] Re-read this document and `frontend/rules.md`; confirm nothing has drifted (`git status`).
- [ ] Follow the rules: **YAGNI**, feature-module structure (co-locate in
      `src/features/routing/`), and reuse existing components/hooks first.
- [ ] Keep global folders shared-only; put feature-specific code in `features/routing/`.
- [ ] Use `@/` alias imports; keep TS strict flags happy (`import type`, no unused symbols).
- [ ] Keep the locked API contract in sync between `types.ts` and the backend implementation.
- [ ] Run `bun run lint` and `bun run build`; do not disable checks to make them pass.
- [ ] Update `frontend/skill.md` in the **same change** for every addition, removal, or update.
