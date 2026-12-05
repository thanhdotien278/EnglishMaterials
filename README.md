<div align="center">

# EnglishMaterials

**Self-hosted English Learning, Assessment & Writing Platform**

[![CI](https://github.com/thanhdotien278/EnglishMaterials/actions/workflows/ci.yml/badge.svg)](https://github.com/thanhdotien278/EnglishMaterials/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/thanhdotien278/EnglishMaterials?color=6d28d9)](https://github.com/thanhdotien278/EnglishMaterials/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript 5.9](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)

A unified bilingual (**Vietnamese** default / **English**) web platform with persistent **Light & Dark** themes — built with **Next.js (App Router)**, **PostgreSQL**, **Drizzle ORM**, and **Better Auth**.

[Features](#-whats-in-v030) · [Quick Start](#-quick-start) · [Legacy Importer](#-legacy-results-importer) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

<br />

<img src="docs/screenshots/course-hub-light.png" alt="EnglishMaterials Course Hub in Light Mode" width="100%" />

</div>

---

## Interface Preview

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/results-detail.png" alt="Student Results Portal & Score Progression" width="100%" />
      <br />
      <strong>Student Results &amp; Revision Progression</strong><br />
      <sub>Multi-attempt history (Attempt 1 → Attempt 2+ with score deltas) &amp; print-ready PDF</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/annotated-essay.png" alt="AnnotatedEssayViewer Inline Error Highlights" width="100%" />
      <br />
      <strong>Inline Error Annotations &amp; Model Rewrite</strong><br />
      <sub>Interactive color-coded error tags (<code>VOC</code>, <code>COH</code>, <code>REG</code>, <code>GR</code>...) &amp; rubric breakdown</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/teacher-classes.png" alt="Teacher & Admin Class Management" width="100%" />
      <br />
      <strong>Class Management &amp; Join Codes</strong><br />
      <sub>Multi-teacher assignments, rotatable Join Codes &amp; per-class AI daily quotas</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/course-hub-dark.png" alt="Course Hub in Dark Mode" width="100%" />
      <br />
      <strong>Persistent Dark Mode &amp; Bilingual UI</strong><br />
      <sub>Instant <code>VI / EN</code> switching and accessible academic purple-gold theme</sub>
    </td>
  </tr>
</table>

---

## Why EnglishMaterials?

Many academic English programs rely on disconnected static pages, shared class passwords, and ad-hoc grading spreadsheets. **EnglishMaterials** consolidates those workflows into one self-hosted platform:

- **Personal accounts & server-side RBAC** across `guest`, `student`, `teacher`, and `admin` roles
- **Bilingual academic interface** (`VI` / `EN`) with instant switching while keeping English learning materials in English
- **Portable PostgreSQL data layer** via Drizzle ORM (runs locally on Docker Compose PostgreSQL 16 and scales cleanly to managed PostgreSQL)

---

## What's in `v0.4.0`

### Epic 1 — App Shell, Auth, RBAC & Course Hub
- **Unified Role-Aware App Shell** — Collapsible desktop sidebar, mobile drawer, sticky topbar, instant `VI / EN` switcher, and persistent `Light / Dark` themes.
- **Personal Authentication & Profile** — Email + Password, Username + Password, and optional Google OAuth powered by Better Auth, plus `/profile` management and forced password rotation (`must_change_password`).
- **Server-Side RBAC & Route Guards** — Protected layouts and API routes with origin validation and `Cache-Control: no-store` on private responses.
- **Course Hub (`/courses`) & Idempotent Seed** — Searchable, filterable catalog across 6 canonical programmes (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), gating private resources by enrolled/assigned class scope while unlocking shared cross-course resources.

### Epic 2 — Class Management & Student Enrollment
- **Classes & Multi-Teacher Assignments (`/teacher/classes`)** — Create and manage classes per course, configure per-class AI daily quotas, rotate Join Codes, and assign multiple teachers with strict RBAC scoping.
- **Student Self-Enrollment (`/profile`)** — Students join active classes using a Join Code and student code (`class_enrollments`), enforcing at most 1 active class per course per student.
- **Bulk CSV Student Roster Import** — Transactional CSV roster upload with preview validation, idempotent account linking/creation, and downloadable UTF-8 BOM initial credentials sheet.

### Epic 3 — Grading Data Layer, Student Results Portal & Revision Loop
- **Canonical Grading Schema & Rubrics** — PostgreSQL tables for `rubrics`, `assignments`, `submissions`, and `grades` with 4 seeded canonical rubrics (`sentence`, `paragraph`, `vstep_task1`, `essay`) and strict Zod payload validation.
- **Legacy HTML Result Importer (`npm run legacy:import`)** — Deterministic parser and idempotent CLI importer to migrate historical static marking HTML reports into PostgreSQL.
- **Student Results Portal (`/my-results` & `/my-results/[submissionId]`)** — Filterable results list, criterion-level rubric breakdown, interactive **`AnnotatedEssayViewer`** with keyboard-accessible inline error highlights, teacher overall feedback, model rewrite (strictly gated by `is_released = true`), and clean `@media print` PDF export.
- **Revision Loop (`Attempt 2+`)** — Students can submit revised drafts when enabled on an assignment and compare score progression across attempts (`+delta` badges per criterion and total score).

### Epic 4 — Teacher Grading Workspace & Class Reports
- **Assignments & Centralized Grading Queue (`/teacher/grading`)** — Create and edit class assignments (`rubric`, `module_type`, revision rules, strict-mode telemetry flags), filter student submissions by class, assignment, status, or integrity flags, and track queue metrics.
- **Split-View Grading Workspace (`/teacher/grading/[submissionId]`)** — Two-column workspace pairing the interactive **`InlineAnnotator`** (text-selection highlight spans with error codes, comments, and suggested fixes) with criterion-level rubric scoring, AI-grade seed fallback, draft save (`teacher_reviewed`), single release (`released`), next-ungraded navigation, and batch release (`/api/teacher/grading/batch-release`).
- **Class Analytics & Reports (`/teacher/reports`)** — Assignment-scoped score distribution, criterion averages, completion rates, first-attempt (`Attempt 1`) leaderboard, common inline mistake breakdown, and UTF-8 BOM CSV export (`/api/teacher/reports?format=csv`).

### Epic 5 — Unified Writing Studio & Server-Side AI Pre-Grading
- **Writing Guides Center (`/writing/guides`)** — Step-by-step academic and VSTEP writing guides featuring toggleable `ClauseHighlighter` color-coding and class-scoped access.
- **5-Mode Timed Writing Practice (`/writing/practice`)** — Unified JSON-driven timed writing workspace with persistent draft autosave, timeout auto-submit, and configurable `strict_mode` integrity telemetry.
- **Server-Side AI Pre-Grading (`/api/ai/grade`)** — Provider-agnostic AI adapter (`Gemini`, `OpenAI`, `Anthropic`) producing structured rubric scores and inline annotations with per-class daily student quotas.

See [ROADMAP.md](ROADMAP.md) for Phase 3+ plans (Interactive Lesson Modules and 4-Skill Mock Test Engine).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Framework** | Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 |
| **Styling & UI** | Tailwind CSS 4, `lucide-react`, `next-themes`, `class-variance-authority` |
| **Database & ORM** | PostgreSQL 16 (Docker Compose), Drizzle ORM, `pg` |
| **Authentication** | Better Auth (Drizzle adapter, `emailAndPassword`, `username` plugin, Google OAuth) |
| **Validation & Testing** | Zod 4, Vitest, Testing Library, JSDOM |

---

## Quick Start

### Prerequisites

- **Node.js** `>= 20` (tested on Node 22 and Node 24)
- **Docker** and **Docker Compose** (for local PostgreSQL 16)

### Setup

1. **Clone the repository and install dependencies:**

   ```bash
   git clone https://github.com/thanhdotien278/EnglishMaterials.git
   cd EnglishMaterials
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env
   ```

   Update `BETTER_AUTH_SECRET` in `.env` with a secure random 32+ character string.

3. **Start PostgreSQL, apply migrations, and seed canonical data:**

   ```bash
   docker compose up -d
   npm run db:migrate
   npm run db:seed
   ```

   *(Optional — local development only)* Seed anonymized demo accounts (`admin`, `teacher`, `student`) with `--with-demo` or `SEED_DEMO_USERS=true` (refused automatically when `NODE_ENV=production` and never overwrites existing users):

   ```bash
   npm run db:seed -- --with-demo
   # or
   SEED_DEMO_USERS=true npm run db:seed
   ```

   | Role | Username | Email | Password |
   |---|---|---|---|
   | `admin` | `demo_admin` | `admin.demo@example.com` | `DemoPass123!` |
   | `teacher` | `demo_teacher` | `teacher.demo@example.com` | `DemoPass123!` |
   | `student` | `demo_student` | `student.demo@example.com` | `DemoPass123!` |

4. **Start the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3500](http://localhost:3500).

### Production Docker & GHCR

Build locally without build-time secret env vars, or pull the multi-arch GHCR image (`ghcr.io/thanhdotien278/englishmaterials`) with PostgreSQL 16:

```bash
BETTER_AUTH_SECRET="replace-with-32-char-random-secret" docker compose -f docker-compose.prod.yml up -d
```

Or build and run the standalone container directly:

```bash
docker build -t englishmaterials:local .
docker run -p 3500:3500 \
  -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5433/english_materials" \
  -e BETTER_AUTH_SECRET="replace-with-32-char-random-secret" \
  -e BETTER_AUTH_URL="http://localhost:3500" \
  englishmaterials:local
```

Verify container readiness via `GET /api/health` (returns HTTP `200` when PostgreSQL is reachable).

---

## Legacy Results Importer

Migrate historical static HTML marking reports into the PostgreSQL grading schema idempotently:

```bash
npm run legacy:import -- --dir ./path/to/legacy-html --dry-run
npm run legacy:import -- --dir ./path/to/legacy-html
```

---

## Environment Variables

All configuration keys are documented in [`.env.example`](.env.example):

| Variable | Purpose | Default / Example |
|---|---|---|
| `POSTGRES_PORT` | Local Docker Compose PostgreSQL host port | `5433` |
| `POSTGRES_USER` | Local PostgreSQL user | `postgres` |
| `POSTGRES_PASSWORD` | Local PostgreSQL password | `postgres` |
| `POSTGRES_DB` | Local PostgreSQL database name | `english_materials` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@127.0.0.1:5433/english_materials` |
| `BETTER_AUTH_SECRET` | Secret key for signing auth sessions | `replace-with-32-char-random-secret` |
| `BETTER_AUTH_URL` | Base URL for Better Auth callbacks | `http://localhost:3500` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID (optional) | `""` |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret (optional) | `""` |
| `AI_PROVIDER` | AI grading adapter (`gemini`, `openai`, `anthropic`) | `gemini` |
| `GEMINI_API_KEY` | Gemini API key (optional, Phase 2) | `""` |
| `OPENAI_API_KEY` | OpenAI API key (optional, Phase 2) | `""` |
| `ANTHROPIC_API_KEY` | Anthropic API key (optional, Phase 2) | `""` |
| `NEXT_PUBLIC_LEGACY_BASE_URL` | Optional base URL for legacy static resources | `""` |

---

## Development & Testing

Run type-checking, unit/component tests, and production build checks before opening a pull request:

```bash
npx tsc --noEmit
npx vitest run --reporter=verbose
npm run build
```

Useful database scripts:

```bash
npm run db:generate     # Generate Drizzle migrations after schema changes
npm run db:migrate      # Apply pending migrations
npm run db:seed         # Seed canonical courses and rubrics idempotently
npm run legacy:import   # Import legacy static HTML grading reports
```

---

## Documentation & Community

- [Roadmap](ROADMAP.md) — Development plan and linked issues
- [Changelog](CHANGELOG.md) — Release history
- [Contributing Guide](CONTRIBUTING.md) — Local setup, PR workflow, and coding standards
- [Code of Conduct](CODE_OF_CONDUCT.md) — Community standards
- [Security Policy](SECURITY.md) — Private vulnerability reporting process
- [GitHub Discussions](https://github.com/thanhdotien278/EnglishMaterials/discussions) — Questions, ideas, and community showcase
- [GitHub Issues](https://github.com/thanhdotien278/EnglishMaterials/issues) — Bug reports, feature requests, and `good first issue` tasks

---

## License

Released under the [MIT License](LICENSE).
