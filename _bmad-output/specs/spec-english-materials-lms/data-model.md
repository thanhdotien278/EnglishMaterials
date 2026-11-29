# Data Model & Contracts

Companion to `SPEC.md` (`SPEC-english-materials-lms`). All tables use standard PostgreSQL types via Drizzle ORM (`src/db/schema/`).

## Core Tables

| Table | Key Columns | Purpose & Rules |
|---|---|---|
| `user` (Better Auth + LMS fields) | `id`, `name`, `email`, `username` (unique), `role` (`student` \| `teacher` \| `admin`), `student_code`, `preferred_lang` (`vi` \| `en`), `must_change_password` | Single identity table across Google, Email, and Username logins. |
| `session`, `account`, `verification` | Better Auth standard tables | Managed by Better Auth Drizzle adapter. |
| `courses` | `id`, `slug` (unique), `title_vi`, `title_en`, `level`, `is_public`, `sort_order` | Top-level programs: `ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`. |
| `classes` | `id`, `course_id`, `code` (unique), `name`, `join_code` (unique), `term`, `ai_daily_quota` (default `5`), `is_active` | Concrete cohorts (`CK1-51`, `CH-35`, `DH58A`). |
| `class_teachers` | `class_id`, `teacher_id`, `assigned_at` (composite PK) | Multi-teacher scoping (`D10`). `admin` bypasses; `teacher` restricted to assigned rows. |
| `class_enrollments` | `id`, `class_id`, `user_id`, `student_code_in_class`, `status`, `joined_at` (unique `class_id, user_id`) | Links students to classes and local codes (`HV07`). |
| `rubrics` | `id`, `code` (unique), `title`, `max_score`, `criteria` (jsonb), `error_codes` (jsonb), `ai_system_prompt` | Seeded rubrics: `sentence`, `paragraph`, `vstep_task1`, `essay`. |
| `assignments` | `id`, `course_id`, `class_id`, `rubric_id`, `module_type`, `title`, `prompt_config` (jsonb), `time_limit_sec`, `allow_revision`, `max_attempts`, `strict_mode`, `block_paste`, `status`, `legacy_ref` | Unified definition for writing tasks and imported legacy result batches. |
| `submissions` | `id`, `assignment_id`, `student_id`, `class_id`, `attempt_no`, `content` (jsonb), `word_count`, `duration_sec`, `telemetry` (jsonb), `is_flagged`, `status`, `submitted_at` | Stores drafts, timed submissions, revisions (`attempt_no >= 1`), and imported student texts. |
| `grades` | `id`, `submission_id`, `grader_type` (`ai` \| `teacher`), `grader_id`, `total_score`, `max_score`, `criteria_scores` (jsonb), `inline_annotations` (jsonb), `model_rewrite`, `overall_feedback`, `is_released`, `released_at` | Single grading contract for both manual teacher marking and AI marking. |
| `ai_usage_logs` | `id`, `user_id`, `class_id`, `provider`, `model`, `tokens_used`, `created_at` | Enforces daily student AI quota (`D13`). |

## Shared JSONB Payload Contracts

### `grades.criteria_scores`
```json
[
  { "key": "task_response", "label": "Task Response", "score": 2.0, "max": 2.5, "comment": "Addresses all parts." }
]
```

### `grades.inline_annotations`
```json
[
  {
    "id": "ann-1",
    "start": 42,
    "end": 58,
    "quote": "have many benefit",
    "errorCode": "GR",
    "comment": "Subject-verb agreement and plural noun needed.",
    "suggestion": "has many benefits"
  }
]
```

### `submissions.telemetry` (`strict_mode`, Phase 2)
```json
{
  "tabSwitches": 2,
  "pasteEvents": [{ "at": "2026-11-29T08:10:00Z", "chars": 140, "blocked": false }]
}
```

## Legacy Import Mapping (`CAP-8`, `D11`)
Target 8 static GitHub Pages result portals for `CK1-51`, `CH35`, and `DH58A`:
- Each portal maps to 1 `assignments` row keyed by `legacy_ref` (repo slug) for idempotency.
- Each student entry creates/reuses a `user` (`username` derived deterministically from class + student code, e.g. `ck1_51_hv07`) + `class_enrollments` row + `submissions` (`attempt_no = 1`, `status = 'released'`) + `grades` (`grader_type = 'teacher'`, `is_released = true`).
