# Technical Stack & Conventions

Companion to `SPEC.md` (`SPEC-english-materials-lms`). Encodes implementation choices from `decisions.md` (`D01–D16`).

## Core Runtime & Frameworks
- **Web Framework:** Next.js (App Router, TypeScript strict mode, Node.js runtime)
- **Styling & UI:** Tailwind CSS + `shadcn/ui` + `lucide-react`
- **Brand & UX Defaults (`D15`):**
  - Purple-and-gold academic identity (`EnglishMaterials`)
  - Default theme: **Light mode** with persistent **Dark mode** toggle
  - Default UI language: **Vietnamese (`vi`)** with instant **VI / EN** toggle; English learning content stays English
- **Database & ORM (`D06`, `D07`):**
  - Local development: **PostgreSQL 16** via `docker-compose.yml`
  - Production target: **Supabase PostgreSQL** via `DATABASE_URL` swap only
  - ORM & Migrations: **Drizzle ORM** + `drizzle-kit` (`pg` / `postgres` driver)
- **Authentication (`D02`, `D07`):**
  - **Better Auth** backed by Drizzle PostgreSQL adapter
  - Enabled methods: `emailAndPassword`, `username` plugin (student codes/usernames), and `google` OAuth social provider
- **AI Marking Adapter (`D13`, Phase 2):**
  - Server-side provider interface (`src/lib/ai/provider.ts`) controlled by `AI_PROVIDER=gemini|openai|anthropic`
  - Default provider: **Gemini API** (`GEMINI_API_KEY`)
  - Structured JSON output validated with `zod` before persistence
- **Deployment & Media (`D04`, `D16`):**
  - Compute: **Vercel** (Next.js App Router Node.js runtime)
  - DNS & Media (Phase 3+): **Cloudflare DNS + Cloudflare R2**
- **Testing & Verification:**
  - Test runner: **Vitest** executed via `npx vitest run --reporter=verbose`
  - Static checks: `npx tsc --noEmit` and `npm run build`

## Route Structure
- `(auth)`: `/login`, `/register`
- `(portal)`:
  - `/` — Role-aware home / public overview (`D09`)
  - `/courses` — Public & class-filtered course catalog + legacy hub links (`CAP-8`)
  - `/my-results` & `/my-results/[submissionId]` — Unified student results & revision loop (`CAP-4`)
  - `/teacher/classes` — Class, teacher assignment & CSV roster import (`CAP-5`)
  - `/teacher/grading` & `/teacher/grading/[submissionId]` — Split-view grading, inline annotator & batch release (`CAP-6`)
  - `/teacher/reports` — Class analytics, Common Mistakes & CSV export (`CAP-7`)
  - `/writing/guides` & `/writing/practice` — Phase 2 Writing Studio (`CAP-9`, `CAP-10`)
  - `/profile` — User settings, password change, Join Code enrollment (`CAP-2`)
- `api`:
  - `/api/auth/[...all]` — Better Auth handler
  - `/api/classes/*` — Join class, CSV import, teacher assignment
  - `/api/grading/*` — Draft save, inline annotations, release / batch release
  - `/api/reports/*` — Analytics queries & CSV export
  - `/api/ai/grade` — Phase 2 server-side AI grading + quota enforcement

## Environment Variables Contract (`.env.example`)
- `DATABASE_URL` (local Docker Postgres now → Supabase pooled/direct Postgres later)
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `AI_PROVIDER` (`gemini` default), `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`
