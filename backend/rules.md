# Project Rules

These rules govern backend work. The repository-wide baseline is **`rules.md`** at the
project root; this file is the canonical source for **backend-specific** detail and
`backend/skill.md` references and briefly summarizes these rules. More specific area rules
apply within the backend but must never contradict the root rules. When a global rule
changes, update the root file first, then this file, then the skill files.

---

## 1. Follow YAGNI (You Aren't Gonna Need It)

Build only what is actually needed **now**.

- Do not add features, layers, configuration, or abstractions "just in case" or for
  hypothetical future requirements.
- Do not build generic frameworks or extension points until a real, present use case
  demands them.
- Prefer the simplest thing that works. Add complexity only when a concrete requirement
  forces it, then refactor at that point.
- Delete speculative or unused code rather than maintaining it.

## 2. Keep `skill.md` in sync with every change (Living Documentation)

`skill.md` must always describe the current reality of the code.

- **Every time anything is added, removed, or updated**, update the relevant `skill.md`
  in the **same change**. A task is not done until its skill document is current.
- Keep file maps, settings/config details, conventions, dependency lists, and status
  accurate. Remove descriptions of things that no longer exist.
- If a new skill file is created for another area (e.g. frontend), apply this same rule
  to it.
- Do not let documentation drift: a future agent relies on these docs as its primary
  context.

## 3. Use a feature-module file structure

Organize code **by feature**, not by technical role.

- Each feature gets its own module/folder, and **everything concerning that feature lives
  inside it**: models, views/endpoints, serializers, services/business logic, URL routing,
  validation, tests, and feature-specific helpers.
- Do not scatter a feature's code across shared global files (e.g. one giant `models.py`
  or `views.py` for every feature). Shared/generic code belongs in a clearly named common
  module only when genuinely shared by multiple features.
- Keep feature boundaries clean: a feature owns its files; cross-feature dependencies
  should be explicit and minimal.
- Example shape (adapt to Django/uv conventions actually in use):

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

- Register each new feature app in `INSTALLED_APPS` and include its URLs from the root
  `config/urls.py` (see `backend/skill.md`).

## 4. Build reusable components whenever possible

Prefer reusable components and helpers over duplicated one-off code.

- Before writing something new, check whether an existing component, utility, or service
  already does it; reuse and extend that first.
- Extract shared logic into a common, well-named module/helper when two or more features
  genuinely need it — but **do not over-engineer**: YAGNI still applies. Extract on real,
  present reuse, not speculation about future needs.
- Keep reusable components focused and single-purpose; avoid "god" utilities that couple
  unrelated features together.
- Applies across the stack: backend services/serializers/helpers and frontend UI
  components alike.
