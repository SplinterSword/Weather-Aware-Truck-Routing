# Frontend Project Rules

These rules govern frontend work. The repository-wide baseline is **`rules.md`** at the
project root; this file is the canonical source for **frontend-specific** detail and
`frontend/skill.md` references and briefly summarizes them. More specific area rules apply
within the frontend but must never contradict the root rules. When a global rule changes,
update the root file first, then this file, then the skill file.

---

## 1. Follow YAGNI (You Aren't Gonna Need It)

Build only what is actually needed **now**.

- Do not add features, libraries, abstractions, or configuration "just in case" or for
  hypothetical future requirements.
- Do not build generic component frameworks or extension points until a real, present
  use case demands them.
- Prefer the simplest thing that works. Add complexity only when a concrete requirement
  forces it, then refactor at that point.
- Delete speculative or unused code rather than maintaining it.

## 2. Keep `skill.md` in sync with every change (Living Documentation)

`frontend/skill.md` must always describe the current reality of the frontend.

- **Every time anything is added, removed, or updated**, update `frontend/skill.md` in
  the **same change**. A task is not done until the skill document is current.
- Keep the file map, dependency list, config details, conventions, and "installed but
  unused" vs "missing" status accurate. Remove descriptions of things that no longer
  exist.
- Do not let documentation drift: future agents rely on this document as their primary
  context.

## 3. Use a feature-module file structure

Organize code **by feature**, not by technical role.

- Each feature gets its own folder, and **everything concerning that feature lives
  inside it**: components, hooks, API/query code, types, utilities, and tests.
- Do not scatter a feature's code across shared global folders. Only genuinely shared
  code belongs in common locations such as `src/components/ui/` (Chakra UI snippets)
  or `src/lib/`.
- Keep feature boundaries clean: cross-feature imports should be explicit and minimal.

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

Prefer reusable components and helpers over duplicated one-off code.

- Before writing a new component, hook, or helper, check whether an existing one already
  does it; reuse and extend that first (start with `src/components/ui/`).
- Extract shared logic into a reusable component/hook/module when two or more features
  genuinely need it — but **do not over-engineer**: YAGNI still applies. Extract on
  real, present reuse, not speculation about future needs.
- Keep reusable components focused and single-purpose; avoid "god" components that
  couple unrelated features together.

## 5. Use Bun as the package manager

The frontend uses **Bun**. It is the only supported package manager for this area.

- Install and sync dependencies with `bun install`; **`bun.lock` is the lockfile of record**.
- Run scripts with `bun run dev`, `bun run build`, `bun run lint`, `bun run preview`.
- Add/remove dependencies with `bun add <pkg>` / `bun remove <pkg>`, then commit the updated
  `bun.lock`. Do not hand-edit the lockfile.
- **Do not use npm, yarn, or pnpm**, and never commit `package-lock.json`, `yarn.lock`, or
  `pnpm-lock.yaml` — competing lockfiles cause dependency drift.
