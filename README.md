# EnglishMaterials

[![CI](https://github.com/thanhdotien278/EnglishMaterials/actions/workflows/ci.yml/badge.svg)](https://github.com/thanhdotien278/EnglishMaterials/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Next.js 16](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6)

Self-hosted English Learning, Assessment & AI Writing Platform built with **Next.js (App Router)**, **PostgreSQL**, **Drizzle ORM**, and **Better Auth**.

EnglishMaterials consolidates fragmented course resources, role-based portals, student results tracking, and writing assessment workflows into a unified bilingual (**Vietnamese** default / **English**) web application with persistent **Light** and **Dark** themes.

---

## Overview

Many academic English programs rely on disconnected static pages, shared static passwords, and ad-hoc grading spreadsheets. EnglishMaterials replaces those fragmented workflows with a single self-hosted web platform featuring:

- **Server-side RBAC & personal authentication** (`guest`, `student`, `teacher`, `admin`)
- **Bilingual academic UI** (`VI` / `EN`) with instant switching while keeping English learning content in English
- **Portable PostgreSQL data layer** via Drizzle ORM (runs locally on Docker Compose PostgreSQL 16 and scales cleanly to managed PostgreSQL)

## Current Status (`v0.1.0`)

The initial open-source release delivers the **Epic 1 foundation**:

- **Unified Role-Aware App Shell** — Responsive sidebar, mobile drawer, sticky topbar, instant `VI / EN` switcher, and persistent `Light / Dark` mode.
- **Personal Authentication & Profile Management** — Google OAuth, Email + Password, and Username + Password authentication powered by Better Auth, plus `/profile` management and forced password rotation (`must_change_password`).
- **Server-Side RBAC & Route Guards** — Protected layouts and API routes for `student`, `teacher`, and `admin` roles with `Cache-Control: no-store` enforcement.
- **Course Hub (`/courses`) & Idempotent Seed** — Searchable, filterable catalog across 6 canonical programs (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`) backed by idempotent PostgreSQL seeding (`npm run db:seed`), gating private external links from unauthenticated guests.

See [ROADMAP.md](ROADMAP.md) for upcoming phases (Class Management & CSV Roster Import, Student Results & Inline Error Annotations, Teacher Split-View Grading, and Server-Side AI Writing Assessment).

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Styling:** Tailwind CSS 4, `lucide-react`, `next-themes`
- **Database & ORM:** PostgreSQL 16 (Docker Compose), Drizzle ORM, `pg`
- **Authentication:** Better Auth (Drizzle adapter, `emailAndPassword`, `username` plugin, Google OAuth)
- **Validation & Testing:** Zod 4, Vitest, Testing Library, JSDOM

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

3. **Start PostgreSQL and apply migrations:**

   ```bash
   docker compose up -d
   npm run db:migrate
   npm run db:seed
   ```

4. **Start the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3500](http://localhost:3500).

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
npm run db:generate   # Generate Drizzle migrations after schema changes
npm run db:migrate    # Apply pending migrations
npm run db:seed       # Seed canonical courses idempotently
```

---

## Documentation & Community

- [Roadmap](ROADMAP.md) — 3–6 month development plan and linked issues
- [Contributing Guide](CONTRIBUTING.md) — Local setup, PR workflow, and coding standards
- [Code of Conduct](CODE_OF_CONDUCT.md) — Community standards
- [Security Policy](SECURITY.md) — Private vulnerability reporting process
- [Changelog](CHANGELOG.md) — Release history
- [GitHub Discussions](https://github.com/thanhdotien278/EnglishMaterials/discussions) — Questions, ideas, and community showcase
- [GitHub Issues](https://github.com/thanhdotien278/EnglishMaterials/issues) — Bug reports, feature requests, and `good first issue` tasks

---

## License

Released under the [MIT License](LICENSE).
