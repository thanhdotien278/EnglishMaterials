# Changelog

All notable changes to **EnglishMaterials** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0] - 2026-12-05

### Added
- **Unified Writing Guides Center (`/writing/guides`) & `ClauseHighlighter` (Story 5.1):** Added structured step-by-step academic and VSTEP writing guides with toggleable clause/functional color-coding and class-scoped access controls (`#26`).
- **5-Mode Timed Writing Practice Studio (`/writing/practice`) (Story 5.2):** Added a JSON-driven timed writing engine across 5 practice modes with persistent draft autosave, timeout auto-submit, and configurable `strict_mode` integrity telemetry (`#27`).
- **Server-Side Multi-Provider AI Pre-Grading (`/api/ai/grade`) (Story 5.3):** Added pluggable server-side AI grading adapter supporting Gemini, OpenAI, and Anthropic with structured rubric scoring, inline error annotations, and per-class daily student quotas (`#27`).
- **Bulk CSV Student Roster Import (Story 2.3):** Added transactional CSV roster import in `/teacher/classes` with preview validation, automatic temporary credential generation, and UTF-8 BOM CSV export.
- **Self-Hosted Docker Packaging & GHCR Publishing:** Added multi-stage `Dockerfile`, `docker-compose.prod.yml`, and `.github/workflows/docker-publish.yml` (`#29`).
- **Admin/Teacher Overviews, Error Handling & UI Modernization:** Added opt-in idempotent demo user seeding (`--with-demo` / `SEED_DEMO_USERS=true`), `/teacher` and `/admin` bilingual overview cards, custom bilingual 404 page, runtime error boundary, route loading skeletons, WebGL `FluidOrb` component, and `shadcn/ui` + `Sonner` toast migration (`#29`, `#30`, `#31`, `#32`, `#34`).

### Changed
- **Class-Scoped Course Hub & Single Active Class per Course:** Scoped private `/courses` and `/` resources to each viewer's enrolled or assigned classes (automatically unlocking shared cross-course Speaking and Writing practice resources) and enforced a maximum of 1 active class enrollment per course per student across self-enrollment and CSV roster import.
- **Course Card Badges & CTAs:** Updated course cards on `/courses` and `/` to display `Class Material` for unlocked courses and `Class Required` linking to `/profile#join-class` (or `/teacher/classes`) for locked courses when signed in.

### Fixed
- Resolved code review findings across Stories 5.1–5.3 (`#28`) and Story 2.3 with expanded regression test coverage.

## [0.3.0] - 2026-12-02

### Added
- **Assignment Management & Teacher Grading Queue (Story 4.1):** Added `/teacher/grading`, assignment creation/update APIs (`/api/teacher/assignments`, `/api/teacher/assignments/[assignmentId]`), and centralized queue filtering (`/api/teacher/grading`) by class, assignment, status, and integrity flags (`#21`).
- **Split-View Grading Workspace, InlineAnnotator & Batch Release (Story 4.2):** Added `/teacher/grading/[submissionId]` split-view workspace with interactive `InlineAnnotator` highlight/comment/suggestion editing, criterion-level rubric scoring, AI pre-grade fallback, `PUT /api/teacher/grading/[submissionId]` draft save or publish, next-ungraded navigation, and `POST /api/teacher/grading/batch-release` (`#21`).
- **Class Reports, First-Attempt Leaderboard & CSV Export (Story 4.3):** Added `/teacher/reports` and `/api/teacher/reports` with completion rates, score distribution buckets, criterion averages, `Attempt 1` leaderboard, common inline error analytics, and formula-injection-safe UTF-8 BOM CSV export (`#21`).

### Fixed
- Resolved code review findings across Stories 4.1–4.3 for RBAC class scoping, report analytics edge cases, grading queue validation, and UI/accessibility tests (`#21`).

## [0.2.0] - 2026-12-02

### Added
- **Class Management & Multi-Teacher Assignments (Story 2.1):** Added `classes` and `class_teachers` tables, RBAC-scoped teacher/admin management UI at `/teacher/classes`, Join Code generation and rotation, per-class AI daily quota settings, and teacher assignment APIs (`#18`).
- **Student Self-Enrollment (Story 2.2):** Added `class_enrollments` schema and `/api/classes/join` endpoint enabling students to join active classes using a Join Code and student code from `/profile` (`#18`).
- **Grading Schema & Canonical Rubrics (Story 3.1):** Added PostgreSQL schema for `rubrics`, `assignments`, `submissions`, and `grades`, idempotent seeding for 4 canonical rubrics (`sentence`, `paragraph`, `vstep_task1`, `essay`), and strict Zod grading/annotation validation (`#19`).
- **Legacy HTML Results Importer (Story 3.2):** Added deterministic legacy HTML parser and idempotent CLI importer (`npm run legacy:import`) to migrate historical static marking reports into PostgreSQL (`#19`).
- **Student Results Portal & AnnotatedEssayViewer (Story 3.3):** Added `/my-results` and `/my-results/[submissionId]` with filtering, criterion-level rubric breakdown, interactive keyboard-accessible `AnnotatedEssayViewer` inline error highlights, teacher feedback, model rewrites (gated by `is_released = true`), and `@media print` PDF stylesheet (`#19`).
- **Revision Loop & Score Progression (Story 3.4):** Added multi-attempt revision submissions (`POST /api/my-results/[submissionId]/revisions`) for `Attempt 2+` with attempt history switching and score progression comparison deltas (`#19`).
- **README Showcase:** Added desktop application screenshots (`docs/screenshots/`) covering Course Hub (Light/Dark), Student Results & Revision Progression, `AnnotatedEssayViewer`, and Teacher Class Management.

### Changed
- **Course Hub & Seed Hardening (Story 1.4):** Extracted legacy course resources into `src/lib/courses/legacy-resources.ts`, wrapped `seedCourses` in a database transaction with symlink-safe CLI execution, and expanded test coverage for `/courses`, `/`, and course catalog queries (`#16`).

### Fixed
- Kept the sidebar expand button accessible in the sticky header when the desktop sidebar is collapsed (`#17`).
- Removed local machine absolute path references from `docs/implementation-plan.md` (`#15`).
- Resolved code review, i18n, accessibility, and security scan findings across Stories 2.1, 2.2, and 3.1–3.4.

## [0.1.0] - 2026-11-30

### Added
- **Unified App Shell & Design System:** Collapsible desktop sidebar, mobile drawer, sticky topbar, academic purple-gold Light/Dark theme tokens, and instant Vietnamese/English (`vi` / `en`) language switching.
- **Authentication & Profile Management:** Better Auth integration with PostgreSQL Drizzle adapter supporting Email + Password, Username + Password, and optional Google OAuth, plus `/profile` updates, password change, and `must_change_password` enforcement.
- **Server-Side RBAC:** Role-aware route and API protection across `guest`, `student`, `teacher`, and `admin` roles with origin validation and `Cache-Control: no-store` on private responses.
- **Course Hub & Database Seeding:** Searchable and filterable `/courses` hub covering 6 canonical programs (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), backed by PostgreSQL schema migrations and idempotent seeding (`npm run db:seed`).
- **Open-Source Governance & CI:** GitHub Actions CI (`tsc`, `vitest`, `next build`), Dependabot configuration, issue/PR templates, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `ROADMAP.md`, `CODEOWNERS`, and `CITATION.cff`.
