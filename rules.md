# Repository Rules

This file is the **canonical baseline for the whole repository**. It combines the shared
engineering rules from `backend/rules.md` and `frontend/rules.md` and adds cross-cutting
rules that improve AI-agent output quality.

**Documentation hierarchy:**

```
rules.md                  ← repo-wide baseline (this file)
├── backend/rules.md      ← backend-specific refinement (canonical for backend details)
│   └── backend/skill.md  ← current-state reference for the backend
└── frontend/rules.md     ← frontend-specific refinement (canonical for frontend details)
    └── frontend/skill.md ← current-state reference for the frontend
```

- Area rules files win when they are **more specific** within their area, but they must
  **never contradict** the rules here.
- When a global rule changes, update this file first, then propagate to the area rules
  files and the skill files.
- When code changes, update every affected `skill.md` in the same change (see rule 2).

## Toolchain baseline

- **Backend (`backend/`): uv.** Use `uv sync`, `uv run python manage.py ...`, `uv add <pkg>`;
  `uv.lock` is the lockfile of record.
- **Frontend (`frontend/`): Bun.** The frontend uses **Bun** as its package manager. Use
  `bun install`, `bun run dev` / `bun run build` / `bun run lint` / `bun run preview`, and
  `bun add <pkg>`; `bun.lock` is the lockfile of record. **Do not use npm, yarn, or pnpm,
  and do not create competing lockfiles.**

---

# Part A — Shared Engineering Rules

## 1. Follow YAGNI (You Aren't Gonna Need It)

Build only what is actually needed **now**.

- Do not add features, libraries, layers, configuration, or abstractions "just in case" or
  for hypothetical future requirements.
- Do not build generic frameworks or extension points until a real, present use case
  demands them.
- Prefer the simplest thing that works. Add complexity only when a concrete requirement
  forces it, then refactor at that point.
- Delete speculative or unused code rather than maintaining it.

## 2. Keep `skill.md` in sync with every change (Living Documentation)

Every `skill.md` must always describe the current reality of its area.

- **Every time anything is added, removed, or updated**, update the relevant `skill.md`
  in the **same change**. A task is not done until its skill document is current.
- Keep file maps, settings/config details, conventions, dependency lists, and status
  accurate. Remove descriptions of things that no longer exist.
- If a new area/skill file is created, apply this same rule to it.
- Do not let documentation drift: future agents rely on these documents as their primary
  context.

## 3. Use a feature-module file structure

Organize code **by feature**, not by technical role.

- Each feature gets its own folder, and **everything concerning that feature lives inside
  it** — code, routing, types, validation, and tests — co-located rather than scattered
  across shared global files.
- Shared/generic code belongs in a clearly named common module **only** when genuinely
  shared by multiple features.
- Keep feature boundaries clean: a feature owns its files; cross-feature dependencies
  should be explicit and minimal.
- Register new modules where the framework requires it (e.g. Django `INSTALLED_APPS` and
  root `config/urls.py` on the backend).

Backend example (see `backend/skill.md`):

```
backend/
├── config/                 # project-level settings, root URLs, ASGI/WSGI
└── <feature>/              # one folder per feature
    ├── __init__.py
    ├── models.py
    ├── views.py
    ├── serializers.py      # when an API layer is introduced
    ├── services.py         # business logic
    ├── urls.py             # feature-local routes
    └── tests/              # tests for this feature
```

Frontend example (see `frontend/skill.md`):

```
src/
├── main.tsx                # app entry point / root providers
├── App.tsx                 # root component / composition
├── index.css               # global styles (Tailwind import)
├── components/ui/          # shared, generated UI primitives (Chakra snippets)
└── features/
    └── <feature>/
        ├── components/     # feature-specific UI
        ├── hooks/          # feature-specific hooks
        ├── api/            # requests / query hooks for this feature
        ├── types.ts        # feature types
        └── <feature>.test.tsx
```

## 4. Build reusable components whenever possible

Prefer reusable components, helpers, and services over duplicated one-off code.

- Before writing something new, check whether an existing component, utility, or service
  already does it; reuse and extend that first (frontend: start with `src/components/ui/`).
- Extract shared logic into a common, well-named module/helper when two or more features
  genuinely need it — but **do not over-engineer**: YAGNI still applies. Extract on real,
  present reuse, not speculation about future needs.
- Keep reusable components focused and single-purpose; avoid "god" utilities/components
  that couple unrelated features together.
- Applies across the stack: backend services/serializers/helpers and frontend components/
  hooks/alike.

---

# Part B — Agent Output Quality Rules

## 5. Verify, don't assume

- Read the actual files and current state before acting; open the relevant `skill.md`,
  check `git status`, and inspect the code you are about to change.
- Check installed tool versions and behavior instead of relying on memory (e.g. Django 6.1,
  Vite 8, React 19 are new enough that assumptions may be stale).
- Prefer running a command to confirm a fact over guessing it. Never invent file paths,
  functions, endpoints, or configuration that you have not verified.

## 6. Ask when ambiguous or high-risk

- If requirements are unclear, or a decision affects product behavior, architecture, or
  data, **ask the user** rather than silently choosing.
- Flag destructive, irreversible, or externally visible actions (deleting data, force
  pushes, schema changes, deployments) before performing them.
- If you must proceed under uncertainty, state your assumption explicitly so it can be
  corrected.

## 7. Keep changes minimal and focused

- Touch only files related to the task. No drive-by refactors, reformats, or unrelated
  cleanups.
- Preserve unfamiliar files or changes — investigate before deleting or overwriting them.
- Prefer targeted edits over rewriting whole files.

## 8. Match existing conventions

- Follow the code's existing style, naming, structure, and patterns.
- Respect the toolchain baseline above: **uv** in `backend/`, **Bun** in `frontend/`. In
  particular, the frontend uses **Bun only** — never npm/yarn/pnpm, and never introduce a
  competing lockfile (see `frontend/rules.md` rule 5).
- Reuse established patterns (e.g. Chakra UI snippets, feature folders) rather than
  introducing a parallel approach.

## 9. Check library APIs before using them

- Verify signatures, options, and defaults against official docs or the installed source
  (Context7 where available) — especially for new, updated, or unfamiliar libraries.
- Do not hallucinate APIs or guess configuration keys; verify first.
- When updating a dependency, check its migration/release notes for breaking changes.

## 10. Validate before declaring done

- Run the relevant checks for the area you changed:
  - backend: `uv run python manage.py check`, `test`, `makemigrations --check`, `migrate`
  - frontend: `bun run lint`, `bun run build`
- Report the commands run and their results honestly; never claim success without evidence.
- Never weaken, skip, or disable checks (lint rules, type checks, tests) just to make them
  pass. Fix the underlying problem.

## 11. Safety & hygiene

- Never put secrets, tokens, or credentials in code or docs; use environment variables.
- Never commit generated artifacts: `.venv/`, `node_modules/`, `dist/`, `db.sqlite3`,
  `__pycache__/`, `.env` files.
- No destructive git operations (force push, hard reset, `git clean -fd`) without explicit
  user confirmation.
- Do not overwrite unrecognized user work; ask first if a file's origin is unclear.

## 12. Handle cross-cutting work deliberately

- Define the API contract (endpoints, payload shapes, auth) with the user before wiring
  the frontend to the backend.
- Keep the boundary clean: the frontend owns UI and client state; the backend owns data,
  business rules, and persistence.
- Do not speculatively change both sides "to match" without a real requirement — YAGNI.
- Remember cross-origin constraints: CORS on the Django side or a Vite dev proxy is
  required before the SPA can call the API.

## 13. Maintain the documentation chain

- This root file is the baseline; area rules files refine it; skill files record current
  state. All three levels must stay consistent.
- When you add or update a rule, propagate it: root → area rules → skill summary.
- When you add, remove, or change code, update every affected `skill.md` in the same
  change (rule 2).

## 14. Leave no debris

- Remove dead code, commented-out code, and stale TODOs that you introduce.
- Delete temporary files/scripts you create once they are no longer needed.
- Keep imports, dependencies, and documentation free of unused entries.

## 15. Report clearly

- End with a concise summary of what changed and why, any assumptions made, checks run,
  and any remaining risks or follow-ups.
- Be honest about what was not done or could not be verified.
