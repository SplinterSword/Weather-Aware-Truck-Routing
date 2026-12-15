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
- **Feature-module structure** — organize `src/` by feature; `src/features/<feature>/` holds everything about that feature (components, hooks, API/query code, types, tests) together; shared UI stays in `src/components/ui/`.
- **Reusable components** — reuse and extend existing components/hooks before creating new ones; extract shared code on real reuse, not hypothetical needs (YAGNI still applies).
- **Bun only** — use `bun install` / `bun run ...`; `bun.lock` is the lockfile of record (see `frontend/rules.md` rule 5).

---

## 1. Project Overview

- **Repository / product name:** `Weather-Aware-Truck-Routing`.
- **Frontend:** a Vite + React 19 + TypeScript single-page application in `frontend/`.
- **Maturity:** **greenfield scaffold.** `src/App.tsx` renders only `<div>Hello World</div>`.
  There is **no routing, no pages, no feature modules, no state management beyond React,
  no API calls, and no tests**.
- **Frontend's intended role (INFERRED from dependencies and the project name):** provide
  the user-facing UI for weather-aware truck routing — visualize routes/weather, let users
  configure or request routes, and display results fetched from the Django backend via
  `axios` + `@tanstack/react-query`. **None of this exists in code yet.**
- **Relationship to backend:** the two halves are currently independent. There is no API
  contract, no HTTP client wrapper, no proxy config, and no CORS setup. See §9.

---

## 2. Tech Stack & Toolchain

| Concern | Choice | Evidence / version |
| --- | --- | --- |
| Language | **TypeScript 6.0.3** | `typescript: ~6.0.3` (dev dep) |
| Runtime / UI lib | **React 19.3.1**, `react-dom` 19.3.1 | `package.json` |
| Build tool / dev server | **Vite 8.4.0** | `vite`, `@vitejs/plugin-react` 6.3.0 |
| React plugin | `@vitejs/plugin-react` 6.3.0 (Oxc-based); `react-refresh` lint plugin | `vite.config.ts`, `eslint.config.js` |
| Styling | **Tailwind CSS 4.3.5** via `@tailwindcss/vite` 4.3.5; imported in `src/index.css` | `@import "tailwindcss";` |
| Component library | **Chakra UI 3.38.0** (+ `@emotion/react` 11.14.0) | `ChakraProvider value={defaultSystem}` |
| Theming | **next-themes 0.4.6** for class-based light/dark mode | `src/components/ui/color-mode.tsx` |
| Server state / data fetching | **TanStack Query 5.108.7** (`@tanstack/react-query`) — installed, **not wired up** | see §8 |
| HTTP client | **axios 1.22.0** — installed, **unused** | see §8 |
| Icons | `lucide-react` 1.91.0 (note: unusual major), `react-icons` 5.7.0 | `package.json` |
| Linting | **ESLint 10.15.0** flat config + `typescript-eslint` 8.73.0, `eslint-plugin-react-hooks` 7.1.1, `eslint-plugin-react-refresh` 0.5.8 | `eslint.config.js` |
| Types | `@types/react` 19.3.0, `@types/react-dom` 19.3.0, `@types/node` 26.6.6 | dev deps |
| Package manager / lockfile | **Bun** (`bun.lock`, lockfileVersion 1) — no `packageManager` field in `package.json`; `node_modules/` is present | `frontend/bun.lock` |
| Testing | **None** | no test framework or test files |

---

## 3. Directory & File Map

All paths are relative to the repository root.

```
frontend/
├── .gitignore               # ignores node_modules, dist, *.local, editor files
├── README.md                # stock Vite React+TS template README (unmodified)
├── bun.lock                 # Bun lockfile (committed)
├── eslint.config.js         # flat ESLint config
├── index.html               # HTML shell: #root + /src/main.tsx, title "frontend"
├── package.json             # scripts + dependencies
├── public/
│   ├── favicon.svg          # site favicon (linked in index.html)
│   └── icons.svg            # icon asset
├── tsconfig.json            # project references only
├── tsconfig.app.json        # compiler options for src/
├── tsconfig.node.json       # compiler options for vite.config.ts
├── vite.config.ts           # Vite config: react() + tailwindcss(), alias support
└── src/
    ├── main.tsx             # app entry: StrictMode > Provider > App
    ├── App.tsx              # root component — renders "Hello World" only
    ├── index.css            # @import "tailwindcss"; (global styles)
    └── components/ui/       # generated Chakra UI snippets
        ├── color-mode.tsx   # ColorModeProvider, useColorMode, ColorModeButton, Light/Dark
        ├── provider.tsx     # ChakraProvider + ColorModeProvider
        ├── toaster.tsx      # toaster instance + <Toaster/> renderer (not mounted)
        └── tooltip.tsx      # reusable Tooltip wrapper
```

> **Feature-module structure (rule in `frontend/rules.md`):** there are no feature modules
> yet. When features are added, give each one a folder under `src/features/<feature>/`
> containing *everything* about it — components, hooks, API/query code, types, utilities,
> and tests — co-located rather than scattered across shared global folders. Only genuinely
> shared code belongs in `src/components/ui/` or `src/lib/`. Reuse existing components
> before creating new ones.

### File-by-file responsibilities

- **`index.html`** — Vite HTML entry. `<div id="root">`, module script `/src/main.tsx`,
  favicon link, `<title>frontend</title>` (**placeholder — should become the product name**).
- **`src/main.tsx`** — creates the React root on `#root`; wraps `<App/>` in `<StrictMode>`
  and the Chakra `<Provider>`. **No `QueryClientProvider`, no router, no `Toaster` mounted.**
- **`src/App.tsx`** — currently just `<div>Hello World</div>`. Root composition goes here.
- **`src/index.css`** — single Tailwind import; no custom global styles yet.
- **`src/components/ui/provider.tsx`** — generated Chakra snippet. `"use client"`; wraps
  `ChakraProvider value={defaultSystem}` around `ColorModeProvider`. This is what `main.tsx`
  uses.
- **`src/components/ui/color-mode.tsx`** — generated Chakra snippet. Exports
  `ColorModeProvider` (next-themes `ThemeProvider` with `attribute="class"`),
  `useColorMode`, `useColorModeValue`, `ColorModeIcon`, `ColorModeButton`, `LightMode`,
  `DarkMode`. Uses `react-icons/lu` (`LuMoon`, `LuSun`).
- **`src/components/ui/toaster.tsx`** — generated Chakra snippet. Exports a `toaster`
  instance (`placement: "bottom-end"`, `pauseOnPageIdle: true`) and `<Toaster/>` renderer.
  **Not rendered anywhere yet** — mount it in the provider tree when toasts are needed.
- **`src/components/ui/tooltip.tsx`** — generated Chakra snippet. Reusable `Tooltip`
  wrapper with `showArrow`, `portalled`, `content`, `disabled` props. Unused so far.
- **`vite.config.ts`** — `react()` + `tailwindcss()` plugins; `resolve.tsconfigPaths: true`
  so Vite resolves the `@/*` tsconfig alias. No dev proxy, no custom server config.
- **`tsconfig.json`** — references `tsconfig.app.json` and `tsconfig.node.json`; no compiler
  options of its own.
- **`tsconfig.app.json`** — options for `src/`: `target ESNext`, `lib ES2023+DOM`,
  `module ESNext`, `moduleResolution Bundler`, `jsx react-jsx`, `noEmit`, `skipLibCheck`,
  `allowArbitraryExtensions`, `allowImportingTsExtensions`, `verbatimModuleSyntax`,
  `moduleDetection force`, strict lint flags (`noUnusedLocals`, `noUnusedParameters`,
  `erasableSyntaxOnly`, `noFallthroughCasesInSwitch`), and path alias `@/* → ./src/*`.
- **`tsconfig.node.json`** — options for `vite.config.ts`: `target es2023`, `module nodenext`,
  `types: ["node"]`, same strict flags, `noEmit`.
- **`eslint.config.js`** — flat config: `globalIgnores(['dist'])`, applies
  `js.configs.recommended`, `tseslint.configs.recommended`,
  `reactHooks.configs.flat.recommended`, `reactRefresh.configs.vite` to `**/*.{ts,tsx}`,
  with `globals.browser`.
- **`bun.lock`** — Bun-generated lockfile; regenerate with `bun install` when deps change.
  Do not hand-edit.
- **`package.json`** — scripts: `dev` (vite), `build` (`tsc -b && vite build`), `lint`
  (`eslint .`), `preview` (`vite preview`). `"type": "module"`, `"private": true`.
- **`README.md`** — unmodified Vite React+TS template docs (mentions Oxc plugin, React
  Compiler, expanding ESLint). Not project-specific.

---

## 4. How to Run (development workflows)

Commands assume Bun is installed (since the lockfile is `bun.lock`); npm also works but
will generate a different lockfile — prefer Bun to keep `bun.lock` authoritative.

```bash
cd frontend

bun install          # install / sync deps from bun.lock (creates node_modules)
bun run dev          # Vite dev server, default http://localhost:5173/
bun run build        # tsc -b && vite build → dist/
bun run preview      # serve the production build locally
bun run lint         # eslint .
```

Notes:

- Vite dev server defaults to port **5173**; if taken, it increments the port.
- `bun run build` type-checks first (`tsc -b`), so strict TS errors (unused locals/params,
  non-erasable syntax) will fail the build.
- `bun run lint` uses the flat ESLint config; `dist/` is ignored.
- There is **no dev proxy** to the Django backend (§9). Cross-origin API calls will need
  a backend CORS setup or a Vite proxy.
- `node_modules/` is already present locally, but `bun install` ensures it matches
  `bun.lock`.

---

## 5. Config Deep Dive

### `vite.config.ts`

```ts
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
})
```

- `react()` — React fast refresh via `@vitejs/plugin-react` (Oxc-based).
- `tailwindcss()` — Tailwind 4 Vite plugin; CSS entry is `src/index.css`.
- `resolve.tsconfigPaths: true` — resolves the `@/*` alias from `tsconfig.app.json`.
  Use `@/` imports for cross-directory imports (e.g. `import { Button } from '@/components/ui/button'`).

### TypeScript

- `tsconfig.json` is a solution file with references only; always use `tsc -b` (as the
  `build` script does), not bare `tsc`.
- `tsconfig.app.json` covers `src/`; `tsconfig.node.json` covers `vite.config.ts`.
- Strict flags worth remembering while coding:
  - `noUnusedLocals` / `noUnusedParameters` — remove unused imports/vars/params.
  - `verbatimModuleSyntax` — use `import type` / `export type` for type-only imports.
  - `erasableSyntaxOnly` — avoid TS syntax that can't be erased (e.g. enums, parameter
    properties) since Vite transpiles without type info.
  - `allowImportingTsExtensions` — `.ts`/`.tsx` extensions in imports are allowed.
  - `noEmit` — no JS output from `tsc`; Vite bundles.

### ESLint

- Flat config (`eslint/config` `defineConfig`); ignores `dist`.
- Recommended presets for JS, TypeScript, react-hooks, and react-refresh (Vite).
- Browser globals declared; no type-aware linting configured yet (the stock README shows
  how to enable `recommendedTypeChecked`).

---

## 6. Installed but Unused / Not Yet Wired

These libraries are installed but currently do nothing — a common source of confusion:

- **`@tanstack/react-query`** — installed, but **no `QueryClientProvider`** wraps the app
  and no `useQuery`/`useMutation` hooks exist. To use it: create a `QueryClient`, wrap
  `<App/>` in `<QueryClientProvider>` in `main.tsx`, then add query hooks in feature `api/`
  folders.
- **axios** — installed, but there is no API client instance, no base URL config, and no
  requests anywhere.
- **`Toaster`** (`src/components/ui/toaster.tsx`) — defined but never mounted; mount it in
  the provider tree in `main.tsx` when toast feedback is needed.
- **`Tooltip`** (`src/components/ui/tooltip.tsx`) — defined but unused.
- **`ColorModeButton`, `LightMode`, `DarkMode`, `useColorModeValue`** — exported by the
  Chakra snippet but unused; available for reuse.
- **`lucide-react`, `react-icons`** — installed; currently only `react-icons/lu` is used
  (inside the color-mode snippet).

**Not installed / missing (INFERRED — commonly needed next):**

- Routing (`react-router-dom` or similar) — no navigation exists.
- Tests (Vitest + React Testing Library, or similar) — none.
- Env/config handling (e.g. `VITE_API_URL` via Vite `import.meta.env`) — none; no `.env`
  files.
- A dedicated API layer (`src/lib/api.ts` or per-feature `api/`) — none.
- Form library, schema validation, state management beyond React state — none.

---

## 7. UI Foundation

- **Chakra UI 3.38** with `defaultSystem` theme via `ChakraProvider` in
  `src/components/ui/provider.tsx`. No custom theme override yet.
- **next-themes** provides class-based dark mode (`attribute="class"`) through
  `ColorModeProvider`; `useColorMode()` is the accessor.
- **Tailwind 4** is imported globally in `src/index.css` via `@import "tailwindcss";` and
  wired through the Vite plugin. Both Chakra and Tailwind are active — be deliberate about
  which one you use for new styling to avoid conflicting approaches.
- The four files in `src/components/ui/` are **generated Chakra snippets**. Treat them as
  shared primitives: reuse/extend them rather than rewriting equivalents in features.

---

## 8. Backend Integration Status

- **No integration exists.** No `axios` calls, no TanStack Query hooks/provider, no API
  base URL, no proxy in `vite.config.ts`, and no CORS config on the Django side.
- The backend (see `backend/skill.md`) currently exposes only Django `admin/` and has no
  API endpoints — so there is nothing to call yet.
- Before wiring the frontend to the backend:
  1. Define the API contract together (endpoints, payload shapes, auth) with the user.
  2. Add `django-cors-headers` (or a Vite dev proxy) on the backend for the `localhost:5173`
     origin.
  3. Then add a reusable API client and TanStack Query provider/hooks in feature `api/`
     folders. Keep this minimal — YAGNI.

---

## 9. Conventions, Gotchas & Risks

1. **`"use client"` directives** in the Chakra snippets are harmless in a Vite SPA (no RSC),
   but leave generated snippet files as-is unless there's a reason to change them.
2. **Strict TypeScript:** unused imports/vars/params will fail `bun run build`; use
   `import type` for types (§5).
3. **No router:** all UI currently lives in `App.tsx`; introducing navigation means adding
   a routing library (YAGNI — only when actually needed).
4. **Query provider missing:** installing TanStack Query is not the same as using it (§6).
5. **Placeholder title/README:** `index.html` says `<title>frontend</title>` and the
   README is the stock template — update when the product identity is settled.
6. **Package manager:** `bun.lock` is committed; prefer `bun install`/`bun run` over npm
   to avoid a competing lockfile.
7. **Two styling systems** (Chakra + Tailwind) coexist — choose one per concern and reuse
   existing primitives.
8. **No tests or CI** — nothing enforces correctness; add tests as features land.

---

## 10. Repo & History Context

- Git history (most recent first):
  - `f4ff9b9` — `setup(frontend): chakra ui` (frontend scaffold + Chakra setup added here)
  - `dba5c0a` — `setup: initial setup of the project done`
  - `7cb2ae7` — `Initial commit`
- Root `.gitignore` ignores only `opencode.json`; `frontend/.gitignore` ignores
  `node_modules`, `dist`, `*.local`, logs, and editor files.
- A file `fs-assessment-spotter.pdf` sits at the repository root (untracked). Its contents
  could not be read by the agent that authored this document. If it defines UI/product
  requirements, obtain them from the user and add them here — do not invent requirements
  from the filename.

---

## 11. Agent Checklist — Before You Code

- [ ] Re-read this document and `frontend/rules.md`; confirm nothing has drifted (`git status`).
- [ ] Follow the rules: **YAGNI** (no speculative work), **feature-module structure** (co-locate everything for a feature under `src/features/<feature>/`), and **reuse existing components/hooks** before creating new ones.
- [ ] Clarify with the user what the UI must actually do (the PDF spec may define this).
- [ ] Check `src/components/ui/` for an existing component before building a new one.
- [ ] Use `@/` alias imports for cross-directory imports; keep TS strict flags happy (`import type`, no unused symbols).
- [ ] Only add `QueryClientProvider`/axios/router when there's a real need; define the API contract before wiring backend calls.
- [ ] Add tests for new behavior once a test setup exists; run `bun run lint` and `bun run build`.
- [ ] Update `frontend/skill.md` in the **same change** for every addition, removal, or update (living documentation).
