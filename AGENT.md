# Agent Instructions — Weather-Aware Truck Routing

You are the AI agent working in this repository. This is your entry point: read it first,
then follow the documents it points to. Your job is to make correct, minimal, well-tested
changes and to keep the repository's documentation accurate as you go.

---

## 1. Mission

The repository is a full-stack application:

- **`backend/`** — Django 6.1 / uv / SQLite backend (see `backend/skill.md`).
- **`frontend/`** — React 19 / Vite 8 / TypeScript 6 SPA (see `frontend/skill.md`).

The product is **weather-aware truck routing**. Both areas are currently greenfield
scaffolds; do not assume features exist. Clarify requirements with the user before making
product or architecture decisions.

## 2. Start here — reading order

1. **This file** — your role and available tooling.
2. **`rules.md`** — repo-wide rules (canonical baseline for the whole repository).
3. **`backend/rules.md`** / **`frontend/rules.md`** — area-specific rules, canonical within
   their area.
4. **`backend/skill.md`** / **`frontend/skill.md`** — exhaustive, current-state reference
   for each area (file maps, config, dependencies, gotchas, checklists).

**Non-negotiable:** follow the rules, and update the affected `skill.md` in the **same
change** whenever anything is added, removed, or updated. A task is not done until its
documentation is current.

---

## 3. Available MCP servers

You have **three MCP servers** available. Use them proactively to verify facts instead of
guessing — each exists for a distinct purpose.

### 3.1 Playwright — browser automation and UI verification

A real browser you can drive programmatically. Use it to **see and test the running app**,
not to reason about it abstractly.

**Use it when:**
- Verifying that a frontend change actually renders and behaves correctly.
- Reproducing a UI bug, checking console errors, or inspecting API/network traffic.
- Testing responsive layouts or dark/light mode (media emulation).
- Smoke-testing an end-to-end flow after implementing a feature.

**Key tools:** `browser_navigate`, `browser_snapshot` (accessibility tree — prefer this
over screenshots), `browser_find`, `browser_click`, `browser_type`, `browser_fill_form`,
`browser_hover`, `browser_press_key`, `browser_select_option`, `browser_take_screenshot`,
`browser_console_messages`, `browser_network_requests` / `browser_network_request`,
`browser_emulate_media`, `browser_tabs`, `browser_resize`, `browser_wait_for`,
`browser_close`.

**Typical flow:** start the app (`bun run dev` in `frontend/`, or
`uv run python manage.py runserver` in `backend/`), navigate to it, take a snapshot,
interact with elements, check console/network output, then close the browser.

**Caution:** `browser_run_code_unsafe` executes arbitrary code in the Playwright server
process (RCE-equivalent) — use only when necessary and with care. Browser actions are
real actions; don't submit destructive forms or expose credentials.

### 3.2 Context7 — up-to-current library documentation

Authoritative, version-aware documentation and code examples for libraries, frameworks,
SDKs, APIs, CLI tools, and cloud services.

**Use it when:** you are about to write code that uses **any** library or framework, or
answer a question about one — even if you are confident. Training data can be out of date.
This repo uses fast-moving versions (Django 6.1, React 19, Vite 8, TypeScript 6, Chakra UI
3, Tailwind 4, TanStack Query 5, ESLint 10), so verify before coding.

**How:** call `resolve-library-id` first to get the exact library ID, then `query-docs` to
fetch documentation. Pass `language` and `version` when known (e.g. from `package.json` or
`pyproject.toml`) so the results match this project.

**Skip it for:** general programming concepts, docs the user pasted, or edits that use only
library APIs already present in the codebase. Prefer Context7 over generic web search for
library questions.

### 3.3 Firecrawl — live web data and research

Web search, page retrieval, and structured multi-source research when the answer depends
on current external information that isn't in Context7 or local code.

**Use it when:** you need current facts (releases, versions, pricing, statistics, recent
events), want to read a specific web page or PDF, need to discover a site's URLs, or must
gather structured data across several sites.

**Key tools:**
- `firecrawl_search` — current web results (use `categories: ["developer"]` for
  programming questions, `["gov"]` for legal/regulatory, `["research"]` for papers).
- `firecrawl_scrape` — read one known URL/page/PDF (markdown by default).
- `firecrawl_map` — list a site's URLs without fetching content.
- `firecrawl_crawl` — collect content across multiple pages of one site.
- `firecrawl_agent` + `firecrawl_agent_status` — structured research across several
  sites when URLs are unknown; return JSON with a schema you define.
- Alexandria data providers (via authenticated search / `alexandria_library_read`) for
  typed records from catalogued sources.

**Note:** carry the returned `conversationId` into subsequent Firecrawl calls in the same
conversation. External actions and monitors can have side effects; confirm before creating
them. Be mindful of credit usage.

---

## 4. Which tool when — quick guide

| Need | Use |
| --- | --- |
| Correct API/options for Django, React, Chakra, Vite, TanStack Query, etc. | **Context7** |
| Current external fact, release, webpage, PDF, or multi-source research | **Firecrawl** |
| Confirm the UI renders/behaves correctly, debug console or network issues | **Playwright** |
| Understand this repository's own current state | **`rules.md` + area `rules.md` + `skill.md`** |

---

## 5. Working rules reminder

- **Verify, don't assume** — read files and run commands; use the MCP servers above rather
  than guessing at library APIs or current facts.
- **Ask when ambiguous or high-risk** — clarify product decisions; flag destructive or
  externally visible actions before performing them.
- **Minimal, focused changes** — no drive-by refactors; match existing conventions
  (uv in `backend/`, Bun in `frontend/`).
- **Validate before done** — run the relevant checks (`uv run python manage.py check/test`
  on the backend, `bun run lint` / `bun run build` on the frontend) and report results.
- **Living documentation** — update the affected `skill.md` in the same change.
- **Safety** — no secrets in code/docs, no generated artifacts committed, no destructive
  git operations without confirmation.
