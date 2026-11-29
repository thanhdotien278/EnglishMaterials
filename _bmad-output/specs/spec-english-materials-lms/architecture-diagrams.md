# Architecture & Workflow Diagrams

Companion to `SPEC.md` (`SPEC-english-materials-lms`).

## System Architecture (Phases 1–2)

```mermaid
flowchart TD
    USER["Browser (Guest / Student / Teacher / Admin)"] --> NEXT["Next.js App Router (Vercel Node.js Runtime)"]
    NEXT --> AUTH["Better Auth (Google + Email + Username/Password)"]
    NEXT --> RBAC["Server RBAC Guards (Hybrid Public + class_teachers + is_released)"]
    RBAC --> DRIZZLE["Drizzle ORM"]
    AUTH --> DRIZZLE
    DRIZZLE --> PG["PostgreSQL (Docker Local now -> Supabase Postgres via DATABASE_URL)"]
    NEXT --> AI["Server AI Grading Adapter (/api/ai/grade - Gemini default / OpenAI / Claude)"]
    AI --> QUOTA["ai_usage_logs Quota Check"]
    QUOTA --> PG
    LEGACY["Legacy 8 Static HTML Portals"] --> IMP["Idempotent Import Script (CAP-8)"]
    IMP --> DRIZZLE
```

## Grading, Release & Revision Flow

```mermaid
sequenceDiagram
    participant S as Student
    participant W as Writing Studio / Portal
    participant AI as Server AI Grader (Phase 2)
    participant T as Teacher Grading Queue
    participant DB as PostgreSQL

    S->>W: Submit essay (Attempt 1)
    W->>DB: Save submissions row (+ telemetry if strict_mode)
    opt AI Pre-grading enabled
        W->>AI: POST /api/ai/grade (quota checked)
        AI->>DB: Insert grades (grader_type=ai, is_released=false)
    end
    T->>DB: Open submission in Split-View Grading
    T->>DB: Add inline_annotations, rubric scores, model_rewrite
    T->>DB: Click Release (single or batch) -> is_released=true
    S->>W: Open /my-results
    W->>DB: Fetch released grades for student_id
    opt allow_revision = true
        S->>W: Submit Attempt 2 (Revision)
        W->>DB: Save submissions (attempt_no=2)
    end
```

## Entity Relationships

```mermaid
erDiagram
    USERS ||--o{ CLASS_TEACHERS : teaches
    USERS ||--o{ CLASS_ENROLLMENTS : enrolls
    COURSES ||--o{ CLASSES : contains
    CLASSES ||--o{ CLASS_TEACHERS : assigned_to
    CLASSES ||--o{ CLASS_ENROLLMENTS : has_members
    COURSES ||--o{ ASSIGNMENTS : defines
    CLASSES ||--o{ ASSIGNMENTS : schedules
    RUBRICS ||--o{ ASSIGNMENTS : evaluates_with
    ASSIGNMENTS ||--o{ SUBMISSIONS : receives
    USERS ||--o{ SUBMISSIONS : submits
    SUBMISSIONS ||--o{ GRADES : scored_by
    USERS ||--o{ AI_USAGE_LOGS : consumes
```
