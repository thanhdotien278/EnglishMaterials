# Changelog

All notable changes to **EnglishMaterials** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- **Course Hub & Seed Hardening (Story 1.4):** Extracted legacy course resources into `src/lib/courses/legacy-resources.ts`, wrapped `seedCourses` in a database transaction with symlink-safe CLI execution (`tsx` devDependency), and expanded test coverage for `/courses`, `/`, and course catalog queries.

### Fixed
- Removed local machine absolute path references from `docs/implementation-plan.md`.

## [0.1.0] - 2026-11-30

### Added
- **Unified App Shell & Design System:** Collapsible desktop sidebar, mobile drawer, sticky topbar, academic purple-gold Light/Dark theme tokens, and instant Vietnamese/English (`vi` / `en`) language switching.
- **Authentication & Profile Management:** Better Auth integration with PostgreSQL Drizzle adapter supporting Email + Password, Username + Password, and optional Google OAuth, plus `/profile` updates, password change, and `must_change_password` enforcement.
- **Server-Side RBAC:** Role-aware route and API protection across `guest`, `student`, `teacher`, and `admin` roles with origin validation and `Cache-Control: no-store` on private responses.
- **Course Hub & Database Seeding:** Searchable and filterable `/courses` hub covering 6 canonical programs (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), backed by PostgreSQL schema migrations and idempotent seeding (`npm run db:seed`).
- **Open-Source Governance & CI:** GitHub Actions CI (`tsc`, `vitest`, `next build`), Dependabot configuration, issue/PR templates, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `ROADMAP.md`, `CODEOWNERS`, and `CITATION.cff`.
