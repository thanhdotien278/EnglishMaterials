# Roadmap

This roadmap outlines the 3–6 month development plan for **EnglishMaterials**, evolving from the unified app foundation (`v0.1.0`) into a complete self-hosted English LMS, assessment portal, and AI-assisted writing studio.

## Phase 1 — Foundation, Unified Results & Teacher Portal

### Epic 1: App Shell, Authentication, RBAC & Course Hub *(v0.1.0 — Completed / Ongoing Polish)*
- Unified role-aware App Shell with instant `VI / EN` switching and persistent `Light / Dark` themes
- Personal accounts via Google OAuth, Email + Password, and Username + Password (Better Auth)
- Server-side RBAC guards (`guest`, `student`, `teacher`, `admin`)
- Searchable Course Hub (`/courses`) and idempotent PostgreSQL seeding
- Starter improvements (completed):
  - [x] [#2](https://github.com/thanhdotien278/EnglishMaterials/issues/2) — Opt-in local demo accounts (`--with-demo` / `SEED_DEMO_USERS=true`) in `src/db/seed.ts`
  - [x] [#23](https://github.com/thanhdotien278/EnglishMaterials/issues/23) — Bilingual custom 404 Not Found page (`src/app/not-found.tsx`)
  - [x] [#24](https://github.com/thanhdotien278/EnglishMaterials/issues/24) — Teacher Overview quick-action cards at `/teacher`

### Epic 2: Class Management, Multi-Teacher Assignments & Roster Enrollment *(In Progress — Stories 2.1 & 2.2 shipped in `v0.2.0`)*
- [x] Admin/teacher class management (`/teacher/classes`), Join Code rotation, and per-class `class_teachers` assignments
- [x] Student self-enrollment with Join Code + student code from `/profile`
- [ ] Bulk CSV student roster import with initial credential sheet export

### Epic 3: Student Results Portal & Revision Loop *(Completed in `v0.2.0`)*
- [x] Canonical grading schema (`rubrics`, `assignments`, `submissions`, `grades`) and rubric validation
- [x] Idempotent CLI import utility (`npm run legacy:import`) for historical static marking reports
- [x] Unified `/my-results` listing filterable by class, assignment, and status
- [x] Criterion-level rubric breakdown, `AnnotatedEssayViewer` inline error highlights, model rewrites (strictly gated by `is_released = true`), and `@media print` PDF export
- [x] Multi-attempt revision loop (`Attempt 2+`) with score progression comparison

### Epic 4: Teacher Grading Workspace & Class Reports *(Completed in `v0.3.0`)*
- [x] Assignment creation/management and centralized `/teacher/grading` queue with status and integrity flag filters
- [x] Two-column split-view grading workspace (`/teacher/grading/[submissionId]`) with `InlineAnnotator`, rubric scoring, draft save, and single/batch release
- [x] Class analytics at `/teacher/reports` (score distribution, completion rate, first-attempt leaderboard, common mistakes, and UTF-8 CSV export)

---

## Phase 2 — Writing Studio & Server-Side AI Pre-Grading *(Completed on `main` — Pending Next Release)*

### Epic 5: Unified Writing Guides, Timed Practice & Pluggable AI Grading
- [x] Interactive writing guides (`/writing/guides`) with toggleable clause color-coding
- [x] JSON-driven timed writing workspace (`/writing/practice`) with autosave, timeout auto-submit, and configurable `strict_mode` integrity telemetry
- [x] Server-side multi-provider AI grading adapter (`Gemini`, `OpenAI`, `Anthropic`) producing structured rubric scores and inline annotations with per-class daily student quotas

---

## Phase 3+ — Packaging & Extended Learning Modules *(In Progress)*

- [x] Self-hosted Docker packaging and automated GHCR image publishing ([#1](https://github.com/thanhdotien278/EnglishMaterials/issues/1))
- [ ] Interactive lesson modules and 4-skill mock test engine

---

Have ideas or priorities you want to discuss? Join us in [GitHub Discussions](https://github.com/thanhdotien278/EnglishMaterials/discussions) or check open [`good first issue`](https://github.com/thanhdotien278/EnglishMaterials/labels/good%20first%20issue) tasks.
