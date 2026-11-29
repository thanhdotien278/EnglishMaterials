---
id: SPEC-english-materials-lms
companions:
  - ../../../decisions.md
  - stack.md
  - data-model.md
  - architecture-diagrams.md
sources:
  - ../../../docs/website-analysis-and-architecture.md
  - ../../../docs/implementation-plan.md
---

> **Canonical contract.** This SPEC and the files in `companions:` are the complete, preservation-validated contract for what to build, test, and validate. Source documents listed in frontmatter are for traceability — consult them only if you need narrative rationale or prose color this contract intentionally omits.

# EnglishMaterials — Unified English Learning, Assessment & AI Writing Platform

## Why

The existing legacy static GitHub Pages ecosystem serving university English courses (CK1, CH/CK2, Life Pre-Intermediate K84/DH/DUOC, and IELTS) is fragmented across 80+ standalone static HTML repositories with inconsistent themes, client-side static passwords, disconnected student progress, and a manual workflow that builds a separate static website for every graded batch. Consolidating these workflows into a single, scalable full-stack web application eliminates manual grading-portal publishing, secures course materials and AI marking behind server-side role-based access, and establishes one unified student learning record starting with Phase 1 (App Shell, Unified Results & Teacher Dashboard) followed by Phase 2 (Writing Studio & AI Marking).

## Capabilities

- **CAP-1**
  - **intent:** Users navigate courses, personal results, writing tools, and teaching dashboards inside one consistent application shell with Vietnamese default UI, instant VI/EN switching, Light default mode, and Dark mode toggle.
  - **success:** Loading any route renders the shared role-aware sidebar/topbar in purple-gold academic styling, toggling VI/EN updates all UI labels without reloading lost state, and toggling Light/Dark persists across page reloads.

- **CAP-2**
  - **intent:** Users authenticate with personal accounts (Google OAuth, Email/Password, or Username/Password) and students join classes either by entering a class Join Code with their student code or via teacher CSV bulk roster import.
  - **success:** A user signs in through each of the three methods, a self-registered student enrolls into a class using its Join Code + `student_code`, and a teacher CSV import creates accounts and class enrollments with downloadable initial credentials.

- **CAP-3**
  - **intent:** Unauthenticated guests browse public courses and open resources while class-gated content, personal results, and teacher workspaces enforce server-side role and class-assignment access control (`admin`, per-class `teacher`, `student`).
  - **success:** Guests view `is_public = true` resources without login; requests to `/my-results` or `/teacher/*` without valid session/role return unauthorized/redirect, and a `teacher` cannot read or grade submissions from a class they are not assigned to in `class_teachers`.

- **CAP-4**
  - **intent:** Students inspect all released grades across classes and assignments in one results portal showing criterion-level rubric scores, inline error annotations, model rewrites, teacher feedback, and multi-attempt revision comparisons.
  - **success:** Logging in as a student displays only their released grades (`is_released = true`), clicking an annotated span displays its error code, explanation, and suggested fix, and assignments with `allow_revision = true` show Attempt 1 vs Attempt 2+ score progression and allow submitting a revision.

- **CAP-5**
  - **intent:** Admins and assigned teachers manage classes, join codes, teacher assignments, and student rosters from one class-management workspace.
  - **success:** An admin creates a class, assigns a teacher via `class_teachers`, rotates its Join Code, and imports a CSV roster that immediately appears in the class enrollment table.

- **CAP-6**
  - **intent:** Teachers evaluate student submissions in a split-view grading workspace supporting text-span selection for inline error-code annotations, criterion rubric scoring with automatic totals, model rewrites, draft saving, and single or batch class release.
  - **success:** A teacher highlights text in a submission, attaches an error code/comment/suggestion, enters criterion scores, saves draft (invisible to student), then clicks Release (single or batch) making the grade immediately visible in `/my-results`.

- **CAP-7**
  - **intent:** Teachers monitor class performance through score distribution, submission completion rates, first-attempt rankings, top recurring error codes (Common Mistakes), and CSV report export.
  - **success:** Selecting a class and assignment renders accurate summary metrics and ranked error-code frequencies matching the underlying `grades` records, and clicking Export downloads a valid UTF-8 CSV file.

- **CAP-8**
  - **intent:** Historical results from the 8 static HTML marking portals (`CK1-51`, `CH35`, `DH58A`) are imported idempotently into the unified database, and the Course Hub provides searchable access bridging active legacy unit/test pages during phased transition.
  - **success:** Running the legacy import script twice produces the exact same number of imported classes, assignments, submissions, and released grades without duplicates, and `/courses` filters and links to legacy unit/test pages cleanly.

- **CAP-9**
  - **intent:** *(Phase 2)* Learners study unified step-by-step writing guides (with toggleable clause/function color-coding and 8-slot paragraph frames) and complete timed writing practice across 5 modes (`Sentence Upgrade`, `VSTEP Task 1`, `Paragraph`, `Essay`, `Life Pre-Int HP1-HP4`) with autosave, auto-submit on timeout, and configurable `strict_mode` integrity telemetry.
  - **success:** A student completes a timed task with autosave surviving page refresh, timeout auto-submitting to `submissions`, and when `strict_mode = true`, tab-switch counts and paste events are recorded and surfaced as `is_flagged` in `/teacher/grading` (with optional paste blocking).

- **CAP-10**
  - **intent:** *(Phase 2)* Student writing submissions are pre-graded server-side against course rubrics through a provider-agnostic AI adapter (default Gemini, switchable to OpenAI or Claude via environment config) while enforcing per-class daily student quotas.
  - **success:** Invoking `/api/ai/grade` executes strictly on the server, persists a `grades` row matching the unified rubric/annotation schema, blocks student requests exceeding `classes.ai_daily_quota` with HTTP 429, and allows unrestricted teacher/admin AI pre-grading.

## Constraints

- **Local-first PostgreSQL portability (`D06`, `D07`):** Run on local PostgreSQL (Docker Compose) with Drizzle ORM and Better Auth using standard PostgreSQL features only; migrating to Supabase Cloud must require changing only `DATABASE_URL` with zero schema or auth rewrites.
- **Server-side authorization and secret isolation (`D09`, `D10`, `D13`):** Eliminate all client-side static passwords; all role/class authorization checks, grade release filters, and AI provider credentials reside exclusively on the server.
- **Zero disruption to active classes (`D05`, `D11`):** Existing GitHub Pages repositories and legacy Supabase RPCs (`rt_api`, `wp_api`, `awe_api`, `aws_api`, `pt_api`) must remain untouched and operational throughout Phases 1–2.
- **Unified human + AI grading contract (`D12`, `D13`):** Teacher manual grading and AI pre-grading write the exact same `grades` structure (`criteria_scores`, `inline_annotations`, `model_rewrite`, `overall_feedback`).
- **Node.js production target (`D04`, `D16`):** Standard Next.js App Router Node.js runtime targeting Vercel for web compute and Cloudflare for DNS and future R2 media storage.

## Non-goals

- Rebuilding the 15 Review/Mock Test apps (`rt_api`) or the 4-skill VSTEP examination engine (deferred to Phase 3).
- Rebuilding the 11-sheet Interactive Unit Lesson engine, Classroom Jigsaw app, or migrating self-hosted MP4/audio files to Cloudflare R2 (deferred to Phase 3).
- Migrating raw historical submission rows from legacy Supabase RPCs (`wp_api`, `rt_api`, `awe_api`, `aws_api`, `pt_api`) into the new database (only the 8 static HTML marking result portals are imported per `D11`).
- Building a non-technical visual CMS / Content Builder or IELTS Google Drive search engine (deferred to Phase 4).
- Payments, subscriptions, or multi-organization SaaS billing.

## Success signal

A teacher imports a class roster via CSV (or opens a Join Code), grades or batch-releases both newly submitted essays and imported historical marking results in `/teacher/grading` with inline error annotations, and a student logs in with a personal account to inspect their rubric scores, annotated mistakes, model rewrites, and revision progress in `/my-results` — completely replacing static per-batch HTML result repositories — followed in Phase 2 by end-to-end timed writing practice and server-side AI pre-grading flowing directly into the same queue.
