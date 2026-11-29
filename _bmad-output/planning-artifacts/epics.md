---
stepsCompleted:
  - step-01-validate-prerequisites
  - step-02-design-epics
  - step-03-create-stories
  - step-04-final-validation
inputDocuments:
  - _bmad-output/specs/spec-levienlanhuong-lms/SPEC.md
  - _bmad-output/specs/spec-levienlanhuong-lms/stack.md
  - _bmad-output/specs/spec-levienlanhuong-lms/data-model.md
  - _bmad-output/specs/spec-levienlanhuong-lms/architecture-diagrams.md
  - decisions.md
  - docs/implementation-plan.md
  - docs/website-analysis-and-architecture.md
---

# EnglishMaterials (LEVIENLANHUONG.COM) - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for **EnglishMaterials (LEVIENLANHUONG.COM)**, decomposing the requirements from `SPEC.md` (`SPEC-levienlanhuong-lms`), Architecture & Stack companions, `decisions.md` (`D01–D16`), and UX requirements into implementable epics and user stories across **Phase 1 (App Shell, Auth/RBAC, Unified Results & Teacher Portal, Legacy Import)** and **Phase 2 (Writing Studio & AI Marking)**.

## Requirements Inventory

### Functional Requirements

- **FR1:** Users can access a single unified application shell (Sidebar + Topbar) that adapts navigation items dynamically by role (`Guest`, `Student`, `Teacher`, `Admin`).
- **FR2:** Users can switch interface language between Vietnamese (default) and English instantly across all navigation, forms, labels, and notifications while keeping English learning content in English.
- **FR3:** Users can switch between Light mode (default) and Dark mode with persistence across reloads.
- **FR4:** Users can register and sign in using Google OAuth.
- **FR5:** Users can register and sign in using Email and Password.
- **FR6:** Users can sign in using Username (e.g., student code `ck1_51_hv07`) and Password via Better Auth username login without exposing user email addresses to clients.
- **FR7:** Authenticated students can join an active class from `/profile` by entering a valid class Join Code and their in-class student code (e.g., `HV07`).
- **FR8:** Authenticated users can update their profile details, preferred language, and change their password (including forced password change flag for teacher-provisioned temporary accounts).
- **FR9:** Unauthenticated guests can browse the landing overview, public course catalog, and resources marked `is_public = true` without logging in.
- **FR10:** Server-side RBAC guards block unauthorized access to class-gated content, `/my-results`, and `/teacher/*` routes; `admin` accesses all classes, `teacher` accesses only classes assigned in `class_teachers`, and `student` accesses only their own enrolled classes and submissions.
- **FR11:** Students can view a unified list of all their submissions and released grades at `/my-results`, filterable by class, assignment type, and grading status.
- **FR12:** Students can open `/my-results/[submissionId]` to view criterion-level rubric scores, total score, overall teacher feedback, and model rewrite — strictly only when `is_released = true`.
- **FR13:** Students can inspect inline error annotations directly highlighted inside their submitted text, revealing the error code (e.g., `GR`, `VOC`, `COH`, `SP`), explanation, and suggested fix.
- **FR14:** When an assignment has `allow_revision = true` and remaining attempts (`attempt_no < max_attempts`), students can submit a revised attempt (`Attempt 2+`) and compare score progression across attempts.
- **FR15:** Admins can create/edit classes under courses (`CK1`, `CH`, `Life Pre-Int`, `IELTS`, `Writing`, `Speaking`), rotate/toggle Join Codes, configure `ai_daily_quota`, and assign or remove teachers via `class_teachers`.
- **FR16:** Admins and assigned teachers can bulk-import a class student roster from CSV (`full_name`, `student_code`, `username`, optional `email`), automatically generating accounts + class enrollments and exporting a downloadable initial credentials sheet.
- **FR17:** Teachers can view a centralized grading queue at `/teacher/grading` filterable by class, assignment, grading status (`submitted`, `ai_graded`, `teacher_reviewed`, `released`), and integrity flag (`is_flagged`).
- **FR18:** Teachers can grade any submission in a 2-column split-view workspace (`/teacher/grading/[submissionId]`) by entering criterion rubric scores (with automatic total calculation), writing a model rewrite and overall feedback, and saving as draft (invisible to students).
- **FR19:** Teachers can highlight arbitrary text spans in a student's submission inside the split-view editor to create, edit, or remove inline error annotations (`errorCode`, `comment`, `suggestion`) conforming to the unified `inline_annotations` schema.
- **FR20:** Teachers can release grades individually or batch-release all reviewed grades for a class/assignment in one action (`is_released = true`, setting `released_at`).
- **FR21:** Teachers can view class analytics at `/teacher/reports` showing score distribution, submission completion rate, first-attempt leaderboard, and top recurring error codes (`Common Mistakes`) aggregated from `inline_annotations`.
- **FR22:** Teachers can export class grade sheets and reports as UTF-8 CSV files.
- **FR23:** An idempotent CLI/import utility parses historical graded results from the 8 static HTML marking portals (`CK1-51`, `CH35`, `DH58A`) and imports classes, assignments (`legacy_ref`), student accounts, submissions, and released grades into PostgreSQL without creating duplicates on re-run.
- **FR24:** `/courses` presents a searchable, filterable Course Hub displaying public resources to guests and bridging students/teachers to active legacy unit/mock-test pages during phased rollout.
- **FR25:** *(Phase 2)* Learners can read unified step-by-step writing guides at `/writing/guides` featuring toggleable clause/functional color-coding and structured 8-slot paragraph / 6-essay / VSTEP frames.
- **FR26:** *(Phase 2)* Learners can complete timed writing tasks at `/writing/practice` via one JSON-driven engine supporting all 5 modes (`Sentence Upgrade`, `VSTEP Task 1`, `Paragraph`, `Essay`, `Life Pre-Int HP1–HP4`) with live word count, step timers, autosave surviving refresh, and automatic submission on timeout.
- **FR27:** *(Phase 2)* When an assignment enables `strict_mode = true`, the writing workspace tracks tab-switch counts and paste events in `submissions.telemetry`, automatically flags suspicious submissions (`is_flagged = true`) for teacher review, and enforces paste blocking when `block_paste = true`.
- **FR28:** *(Phase 2)* Submitting or requesting AI pre-grading calls `/api/ai/grade` on the server using a provider-agnostic AI adapter (default Gemini, switchable to OpenAI/Claude via env) to produce rubric-aligned `criteria_scores`, `inline_annotations`, `model_rewrite`, and `overall_feedback`, enforcing per-class daily student quotas via `ai_usage_logs` (HTTP 429 on breach; unlimited for teachers/admins).

### NonFunctional Requirements

- **NFR1 (PostgreSQL Portability):** The data layer uses Drizzle ORM with standard PostgreSQL features only on local Docker Compose PostgreSQL 16 so migrating to Supabase Cloud requires changing only `DATABASE_URL` with zero schema or query rewrites (`D06`, `D07`).
- **NFR2 (Zero Client-Side Passwords & Secret Isolation):** No static passwords or AI API keys ever ship to client bundles; all authorization checks, grade release filters, and AI provider calls execute strictly server-side (`D09`, `D10`, `D13`).
- **NFR3 (Zero Disruption to Legacy Systems):** Existing GitHub Pages sites and Supabase RPCs (`rt_api`, `wp_api`, `awe_api`, `aws_api`, `pt_api`) remain untouched throughout Phases 1–2 (`D05`, `D11`).
- **NFR4 (Unified Human + AI Grading Schema):** Manual teacher grading and AI pre-grading persist to the exact same `grades` contract (`criteria_scores`, `inline_annotations`, `model_rewrite`, `overall_feedback`) (`D12`, `D13`).
- **NFR5 (Idempotent Data Migration & Seeding):** Database seeds and the legacy HTML results import script are safely re-runnable without duplicating records (`CAP-8`).
- **NFR6 (Performance & Reliability):** Writing autosave persists drafts reliably without data loss on accidental refresh; server-side AI grading validates JSON output with `zod` and handles upstream timeouts gracefully.
- **NFR7 (Deployment Readiness):** Application runs on Next.js App Router standard Node.js runtime targeting Vercel with Cloudflare DNS and future R2 compatibility (`D04`, `D16`).
- **NFR8 (Quality Gates):** Core business logic (rubric scoring, RBAC guards, CSV roster parser, legacy HTML parser, common mistakes aggregation, AI quota limiter) is covered by automated Vitest tests (`npx vitest run --reporter=verbose`), strict TypeScript (`npx tsc --noEmit`), and clean `npm run build`.

### Additional Requirements

- **Starter Template (Impacts Epic 1 Story 1):** Greenfield Next.js App Router + TypeScript + Tailwind CSS + `shadcn/ui` + `lucide-react` + `vitest` initialized directly inside `/Users/Super/EnglishMaterials`.
- **Local Database Runtime:** `docker-compose.yml` running PostgreSQL 16 with persistent volume, `drizzle.config.ts`, migration scripts, and `.env.example` documenting `DATABASE_URL`, `BETTER_AUTH_*`, `GOOGLE_CLIENT_*`, and `AI_PROVIDER` / provider API keys.
- **Authentication Stack:** Better Auth (`better-auth`) configured with Drizzle PostgreSQL adapter, `emailAndPassword`, `username` plugin, and `google` OAuth provider, plus custom LMS user fields (`role`, `student_code`, `preferred_lang`, `must_change_password`).
- **Database Schema (10 Core Tables):** Better Auth tables (`user`, `session`, `account`, `verification`) + LMS tables (`courses`, `classes`, `class_teachers`, `class_enrollments`, `rubrics`, `assignments`, `submissions`, `grades`, `ai_usage_logs`).
- **Seed Data:** Initial seed script populating 6 courses (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), 4 standardized rubrics (`sentence`, `paragraph`, `vstep_task1`, `essay`) with error-code definitions extracted from `rubric-cham-chua-writing-tong-hop`, and local dev demo accounts (`admin`, `teacher`, `student`).
- **Legacy HTML Parser:** Dedicated parser (`src/lib/legacy/result-parser.ts`) + CLI runner (`scripts/import-legacy-results.ts`) capable of extracting structured student scores, rubric breakdowns, annotations, and feedback from the 8 static `*-result-*.html` repositories.
- **AI Provider Abstraction (Phase 2):** Pluggable adapter (`src/lib/ai/provider.ts`) supporting `GeminiProvider` (default), `OpenAIProvider`, and `AnthropicProvider` selected via `AI_PROVIDER` environment variable.

### UX Design Requirements

- **UX-DR1 (Academic Purple-Gold Design Tokens):** Define semantic CSS/Tailwind design tokens preserving the `LEVIENLANHUONG.COM` purple-and-gold academic brand identity with WCAG AA contrast across Light mode (default) and Dark mode (`D15`).
- **UX-DR2 (Responsive Role-Aware App Shell):** Build collapsible desktop sidebar + mobile drawer + sticky topbar containing breadcrumb/context, instant `VI / EN` switcher (default `VI`), Light/Dark toggle, and user profile menu.
- **UX-DR3 (Unified Authentication & Class Join UX):** Clean login/register screens supporting Email or Username input in a unified credential field alongside a prominent "Continue with Google" button, plus a streamlined Join Code + Student Code card on `/profile`.
- **UX-DR4 (`AnnotatedEssayViewer` Component):** Render student essays with distinct color-coded inline highlights by error category (`GR`, `VOC`, `COH`, `SP`, `TR`, etc.); clicking or focusing a highlight opens an accessible popover/panel showing error code, explanation, and suggested correction.
- **UX-DR5 (`InlineAnnotator` Split-View Grading Component):** Two-column teacher grading layout (left: scrollable prompt + selectable student text with live highlight creation toolbar + telemetry warning badge; right: criterion score sliders/inputs with live total calculation, model rewrite editor, overall feedback, Save Draft, and Release actions).
- **UX-DR6 (Attempt Progression & Revision Comparison):** Visual score badge and attempt switcher (`Attempt 1` vs `Attempt 2+`) showing score delta per criterion on `/my-results/[submissionId]` and `/teacher/grading/[submissionId]`.
- **UX-DR7 (Print/PDF Student Score Sheet):** Clean print stylesheet (`@media print`) on `/my-results/[submissionId]` so students can print or save their rubric breakdown, annotated essay, and model rewrite cleanly without sidebar chrome.
- **UX-DR8 (Writing Studio Workspace & Clause Highlighter — Phase 2):** Interactive clause/function color-coding toggle on `/writing/guides` and distraction-free timed writing workspace on `/writing/practice` with live step timer, word counter, autosave indicator, and clear `strict_mode` indicator banner.
- **UX-DR9 (Empty, Loading & Error States):** Consistent skeleton loaders, informative empty states (e.g., "Chưa có bài chấm nào được công bố" / "Tham gia lớp bằng Join Code"), and toast notifications in both VI and EN.

### FR Coverage Map

- **FR1:** Epic 1 — Role-aware unified application shell (Sidebar + Topbar)
- **FR2:** Epic 1 — Instant VI (default) / EN interface switching
- **FR3:** Epic 1 — Persistent Light (default) / Dark theme switching
- **FR4:** Epic 1 — Google OAuth registration & sign-in
- **FR5:** Epic 1 — Email + Password registration & sign-in
- **FR6:** Epic 1 — Username + Password sign-in without exposing emails
- **FR7:** Epic 2 — Student self-enrollment via class Join Code + student code
- **FR8:** Epic 1 — Profile management, preferred language, password change & forced reset
- **FR9:** Epic 1 — Guest browsing of public overview and `is_public = true` resources
- **FR10:** Epic 1 — Server-side RBAC guards (`admin`, per-class `teacher`, `student`)
- **FR11:** Epic 3 — Unified `/my-results` submission & released grade listing with filters
- **FR12:** Epic 3 — Student score detail view (rubric breakdown, feedback, model rewrite when `is_released = true`)
- **FR13:** Epic 3 — Interactive `AnnotatedEssayViewer` inline error highlights & suggestions
- **FR14:** Epic 3 — Multi-attempt revision submission (`Attempt 2+`) & score progression diff
- **FR15:** Epic 2 — Admin class creation/editing, Join Code rotation, quota config & `class_teachers` assignment
- **FR16:** Epic 2 — Teacher/Admin CSV bulk roster import with generated accounts & downloadable credential sheet
- **FR17:** Epic 4 — Centralized `/teacher/grading` queue with class/assignment/status/flag filters
- **FR18:** Epic 4 — Split-view rubric grading workspace, live total score, model rewrite & draft save
- **FR19:** Epic 4 — Interactive text-span selection for inline error-code annotations
- **FR20:** Epic 4 — Single and batch class grade release (`is_released = true`, `released_at`)
- **FR21:** Epic 4 — Class reports (score distribution, completion rate, first-attempt leaderboard, Common Mistakes)
- **FR22:** Epic 4 — UTF-8 CSV export for class grade sheets & reports
- **FR23:** Epic 3 — Idempotent import of 8 legacy static HTML marking result portals (`CK1-51`, `CH35`, `DH58A`)
- **FR24:** Epic 1 — Searchable `/courses` hub bridging public catalog & active legacy unit/test pages
- **FR25:** Epic 5 — Unified `/writing/guides` with toggleable clause color-coding & structured frames
- **FR26:** Epic 5 — JSON-driven `/writing/practice` timed engine across 5 modes with autosave & auto-submit
- **FR27:** Epic 5 — Configurable `strict_mode` integrity telemetry (tab switches, paste log/block, `is_flagged`)
- **FR28:** Epic 5 — Server-side multi-provider `/api/ai/grade` (Gemini default, OpenAI/Claude) & per-class daily quota

## Epic List

### Epic 1: Nền tảng Cổng học tập, Xác thực cá nhân & Course Hub *(Phase 1)*
Khách xem được trang chủ và tài liệu mở trong khung giao diện Tím–Vàng học thuật thống nhất (VI/EN, Light/Dark); người dùng đăng nhập cá nhân qua Google, Email/Password hoặc Username/Password với phân quyền server-side `admin`/`teacher`/`student` và điều hướng qua Course Hub `/courses`.
**FRs covered:** FR1, FR2, FR3, FR4, FR5, FR6, FR8, FR9, FR10, FR24

### Epic 2: Quản lý Lớp học, Đa Giảng viên & Ghi danh Học viên *(Phase 1)*
Admin tạo/quản lý lớp học, xoay Join Code, cấu hình quota và phân công giảng viên theo lớp (`class_teachers`); học viên tự ghi danh bằng Join Code + mã học viên hoặc được giảng viên import hàng loạt từ CSV kèm xuất bảng thông tin đăng nhập ban đầu.
**FRs covered:** FR7, FR15, FR16

### Epic 3: Cổng Kết quả Học viên, Vòng lặp Sửa bài & Nhập Lịch sử Điểm cũ *(Phase 1)*
Dữ liệu 8 đợt kết quả tĩnh cũ (`CK1-51`, `CH35`, `DH58A`) được nhập idempotent vào hệ thống; học viên truy cập `/my-results` để xem điểm Rubric chi tiết, bấm xem highlight lỗi inline (`AnnotatedEssayViewer`), bản viết lại mẫu, in phiếu điểm và nộp bản sửa (`Attempt 2+`) có so sánh tiến bộ.
**FRs covered:** FR11, FR12, FR13, FR14, FR23

### Epic 4: Cổng Chấm bài Giảng viên, Gắn lỗi Inline & Báo cáo Lớp *(Phase 1)*
Giảng viên xử lý hàng đợi bài nộp tại `/teacher/grading`, chấm trên màn hình 2 cột có công cụ bôi đen gắn mã lỗi inline, lưu nháp hoặc công bố điểm 1 bài/cả lớp, và theo dõi phân bố điểm, xếp hạng lần 1, Top lỗi sai phổ biến (`Common Mistakes`) kèm xuất CSV tại `/teacher/reports`.
**FRs covered:** FR17, FR18, FR19, FR20, FR21, FR22

### Epic 5: Writing Studio Hợp nhất & Chấm chữa AI phía Server *(Phase 2)*
Học viên học lý thuyết viết có bật/tắt tô màu mệnh đề (`/writing/guides`), luyện viết bấm giờ trên 1 engine cho cả 5 chế độ có autosave, tự nộp và `strict_mode` telemetry, đồng thời nhận tiền chấm AI phía server theo chuẩn Rubric (mặc định Gemini, đổi được OpenAI/Claude, có quota ngày theo lớp).
**FRs covered:** FR25, FR26, FR27, FR28


---

## Epic 1: Nền tảng Cổng học tập, Xác thực cá nhân & Course Hub

Khách xem được trang chủ và tài liệu mở trong khung giao diện Tím–Vàng học thuật thống nhất (VI/EN, Light/Dark); người dùng đăng nhập cá nhân qua Google, Email/Password hoặc Username/Password với phân quyền server-side `admin`/`teacher`/`student` và điều hướng qua Course Hub `/courses`.

### Story 1.1: Khởi tạo dự án Next.js, PostgreSQL Local & App Shell Song ngữ Tím–Vàng

As a người dùng của `LEVIENLANHUONG.COM`,
I want truy cập một khung ứng dụng duy nhất mang bản sắc tím–vàng học thuật có chuyển đổi VI/EN và Light/Dark mượt mà,
So that tôi có trải nghiệm nhất quán trên mọi thiết bị ngay từ trang đầu tiên.

**Acceptance Criteria:**

**Given** môi trường phát triển cục bộ chạy `docker compose up -d`
**When** khởi tạo dự án Next.js App Router + TypeScript + Tailwind CSS + `shadcn/ui` + Drizzle ORM + Vitest cùng `.env.example`
**Then** ứng dụng kết nối thành công tới PostgreSQL 16 local chỉ thông qua `DATABASE_URL` (chuẩn PostgreSQL thuần để chuyển sang Supabase sau này, `NFR1`, `NFR7`)
**And** `npx tsc --noEmit`, `npx vitest run --reporter=verbose` và `npm run build` đều đạt PASS (`NFR8`)

**Given** người dùng mở ứng dụng trên Desktop hoặc Mobile
**When** trang tải lần đầu (`FR1`, `FR2`, `FR3`, `UX-DR1`, `UX-DR2`, `UX-DR9`)
**Then** hiển thị Unified App Shell (Sidebar thu gọn được trên Desktop / Drawer trên Mobile + Sticky Topbar) với tông màu Tím–Vàng học thuật đạt chuẩn tương phản WCAG AA
**And** mặc định hiển thị Light mode và ngôn ngữ giao diện Tiếng Việt (`vi`)
**And** bấm nút chuyển `VI / EN` cập nhật tức thì toàn bộ nhãn giao diện mà không mất trạng thái trang
**And** bấm nút chuyển `Light / Dark` lưu trạng thái bền vững qua lần tải lại trang

### Story 1.2: Xác thực Tài khoản cá nhân (Google, Email & Username) và Hồ sơ Người dùng

As a học viên hoặc giảng viên,
I want đăng nhập bằng Google, Email/Password hoặc Username/Password và quản lý hồ sơ cá nhân tại `/profile`,
So that mọi tiến độ và kết quả học tập gắn chặt với tài khoản riêng của tôi mà không cần nhớ mật khẩu tĩnh theo từng trang.

**Acceptance Criteria:**

**Given** Better Auth được cấu hình với Drizzle PostgreSQL adapter (`user`, `session`, `account`, `verification`) cùng các trường mở rộng `username`, `role`, `student_code`, `preferred_lang`, `must_change_password`
**When** người dùng mở `/register` hoặc `/login` (`FR4`, `FR5`, `FR6`, `UX-DR3`)
**Then** người dùng đăng ký và đăng nhập thành công bằng Email + Password, Google OAuth, hoặc Username + Password trong cùng một biểu mẫu đăng nhập thống nhất
**And** luồng đăng nhập bằng Username xử lý hoàn toàn phía server qua Better Auth `username` plugin và không bao giờ làm lộ địa chỉ email người dùng ra client (`NFR2`)
**And** nhập sai mật khẩu/tài khoản trả về thông báo lỗi chung song ngữ VI/EN rõ ràng

**Given** người dùng đã đăng nhập mở `/profile` (`FR8`)
**When** cập nhật họ tên, `preferred_lang`, hoặc đổi mật khẩu
**Then** thay đổi được lưu vào bảng `user` và áp dụng ngay cho phiên làm việc
**And** nếu tài khoản có cờ `must_change_password = true`, hệ thống hiển thị lời nhắc đổi mật khẩu và xóa cờ sau khi đổi thành công

### Story 1.3: Kiểm soát Truy cập Phía Server (Hybrid Public/Private & RBAC Guards)

As a quản trị viên và giảng viên,
I want mọi route riêng tư và API bảo vệ nghiêm ngặt phía server theo vai trò (`admin`, `teacher`, `student`),
So that khách chỉ xem được học liệu công khai còn bài làm và cổng chấm bài hoàn toàn được bảo mật.

**Acceptance Criteria:**

**Given** các hàm bảo vệ phía server (`requireSession`, `requireRole`, `canAccessClass`) và Next.js middleware (`FR9`, `FR10`, `NFR2`)
**When** khách chưa đăng nhập truy cập `/my-results` hoặc `/teacher/*`
**Then** trình duyệt bị chuyển hướng về `/login` (kèm `callbackUrl`), còn các API riêng tư trả về HTTP `401 Unauthorized`
**And** khi tài khoản `student` truy cập `/teacher/*` hoặc API giảng viên, hệ thống trả về trang không đủ quyền / HTTP `403 Forbidden`
**And** sidebar trong App Shell tự động ẩn/hiện đúng nhóm mục điều hướng tương ứng với vai trò hiện tại (`Guest`, `Student`, `Teacher`, `Admin`) (`FR1`)
**And** bộ unit tests Vitest kiểm chứng đầy đủ ma trận phân quyền cho `Guest`, `Student`, `Teacher`, và `Admin` (`NFR8`)

### Story 1.4: Trang chủ Theo vai trò & Course Hub (`/courses`) kết nối Tài nguyên Cũ

As a khách truy cập, học viên hoặc giảng viên,
I want duyệt danh mục khóa học, tìm kiếm tài nguyên mở và đi tới các bài học/đề thi hiện có từ một cổng duy nhất,
So that tôi không còn phải tự nhớ hàng chục đường dẫn GitHub Pages rời rạc trong thời gian chuyển đổi.

**Acceptance Criteria:**

**Given** bảng `courses` đã được tạo và seed idempotent (`NFR5`) với 6 chương trình (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`) kèm danh mục liên kết tài nguyên hiện hành
**When** khách chưa đăng nhập truy cập `/` hoặc `/courses` (`FR9`, `FR24`)
**Then** hệ thống hiển thị Trang giới thiệu + các khóa học/tài nguyên có `is_public = true` và gắn nhãn yêu cầu đăng nhập cho học liệu theo lớp
**And** người dùng có thể tìm kiếm theo từ khóa và lọc theo khóa học/loại tài nguyên ngay trên `/courses`
**And** khi học viên hoặc giảng viên đã đăng nhập truy cập `/`, hệ thống hiển thị Dashboard tóm tắt theo vai trò kèm liên kết nhanh đến `/courses`, `/my-results` hoặc `/teacher`
**And** toàn bộ đường dẫn tài nguyên cũ mở mượt ở tab mới mà không thay đổi hay làm gián đoạn các repo GitHub Pages hiện tại (`NFR3`)


---

## Epic 2: Quản lý Lớp học, Đa Giảng viên & Ghi danh Học viên

Admin tạo/quản lý lớp học, xoay Join Code, cấu hình quota và phân công giảng viên theo lớp (`class_teachers`); học viên tự ghi danh bằng Join Code + mã học viên hoặc được giảng viên import hàng loạt từ CSV kèm xuất bảng thông tin đăng nhập ban đầu.

### Story 2.1: Quản lý Lớp học, Join Code & Phân công Đa Giảng viên (`/teacher/classes`)

As a quản trị viên (`admin`) hoặc giảng viên (`teacher`),
I want tạo lớp học theo khóa, quản lý Join Code, cấu hình hạn mức AI ngày và phân công giảng viên phụ trách từng lớp,
So that mỗi lớp (`CK1-51`, `CH-35`, `DH58A`) có không gian riêng và mỗi giảng viên chỉ quản lý đúng lớp được giao.

**Acceptance Criteria:**

**Given** tạo 2 bảng `classes` (`id`, `course_id`, `code`, `name`, `join_code`, `term`, `ai_daily_quota`, `is_active`) và `class_teachers` (`class_id`, `teacher_id`, `assigned_at`)
**When** `admin` truy cập `/teacher/classes` (`FR15`)
**Then** `admin` có thể tạo/sửa lớp thuộc một khóa học trong `courses`, đặt `ai_daily_quota` (mặc định `5`), bật/tắt trạng thái hoạt động, tạo mới/xoay `join_code` duy nhất, và thêm/gỡ tài khoản `teacher` khỏi `class_teachers`
**And** khi tài khoản `teacher` truy cập `/teacher/classes` hoặc API lớp học (`FR10`), hệ thống chỉ trả về các lớp có mặt giảng viên đó trong `class_teachers`; mọi truy cập vào lớp không được phân công đều bị server chặn với HTTP `403 Forbidden`
**And** kiểm thử Vitest xác nhận `requireTeacherForClass` cho phép `admin` với mọi lớp, cho phép `teacher` với lớp được giao, và chặn `teacher` với lớp ngoài phạm vi (`NFR8`)

### Story 2.2: Học viên Tự Ghi danh Lớp bằng Join Code & Mã Học viên

As a học viên đã đăng nhập,
I want nhập Mã tham gia lớp (Join Code) cùng Mã học viên của mình (vd `HV07`) tại `/profile`,
So that tôi tự động vào đúng lớp học và mở khóa các bài tập, kết quả thuộc lớp đó.

**Acceptance Criteria:**

**Given** tạo bảng `class_enrollments` (`id`, `class_id`, `user_id`, `student_code_in_class`, `status`, `joined_at` với khóa duy nhất `(class_id, user_id)`)
**When** học viên nhập `join_code` hợp lệ của một lớp đang `is_active = true` kèm `student_code_in_class` tại `/profile` (`FR7`, `UX-DR3`)
**Then** server tạo bản ghi `class_enrollments`, cập nhật danh sách lớp của tôi trên `/profile` và Dashboard `/` ngay lập tức
**And** khi học viên nhập `join_code` sai, của lớp đã đóng (`is_active = false`), hoặc đã ghi danh lớp đó trước rồi, hệ thống trả về thông báo lỗi song ngữ VI/EN rõ ràng mà không tạo bản ghi trùng (`UX-DR9`)

### Story 2.3: Import Danh sách Lớp hàng loạt từ CSV & Xuất Phiếu Tài khoản Ban đầu

As a quản trị viên hoặc giảng viên được phân công lớp,
I want tải lên file CSV danh sách lớp để tự động tạo tài khoản `username/password` tạm và ghi danh toàn bộ học viên trong 1 bước,
So that học viên chưa quen tự đăng ký vẫn có thể đăng nhập vào xem kết quả và làm bài ngay lập tức.

**Acceptance Criteria:**

**Given** giảng viên được phân công lớp (hoặc `admin`) mở hộp thoại Import CSV trong chi tiết lớp tại `/teacher/classes` (`FR16`)
**When** tải lên file CSV có cột `full_name, student_code, username` (và `email` tùy chọn)
**Then** giao diện hiển thị bảng xem trước (Preview) chỉ rõ từng dòng hợp lệ và lỗi định dạng (thiếu tên, trùng `username`, sai định dạng email) trước khi bấm xác nhận
**And** khi xác nhận, server thực thi transaction tạo mới tài khoản Better Auth chưa tồn tại với mật khẩu tạm ngẫu nhiên an toàn và gắn cờ `must_change_password = true`, hoặc liên kết tài khoản đã có vào `class_enrollments` một cách idempotent (`NFR2`, `NFR5`)
**And** ngay sau khi import xong, giảng viên tải xuống được file CSV UTF-8 (có BOM hỗ trợ mở thẳng bằng Excel không lỗi tiếng Việt) chứa danh sách `full_name, student_code, username, temp_password` để phát cho lớp (mật khẩu tạm chỉ hiển thị 1 lần duy nhất lúc xuất, không lưu dạng plain-text trong DB)
**And** unit tests Vitest kiểm chứng CSV parser/validator với các ca hợp lệ, thiếu cột, trùng dòng và ký tự tiếng Việt có dấu (`NFR8`)


---

## Epic 3: Cổng Kết quả Học viên, Vòng lặp Sửa bài & Nhập Lịch sử Điểm cũ

Dữ liệu 8 đợt kết quả tĩnh cũ (`CK1-51`, `CH35`, `DH58A`) được nhập idempotent vào hệ thống; học viên truy cập `/my-results` để xem điểm Rubric chi tiết, bấm xem highlight lỗi inline (`AnnotatedEssayViewer`), bản viết lại mẫu, in phiếu điểm và nộp bản sửa (`Attempt 2+`) có so sánh tiến bộ.

### Story 3.1: Schema Bài tập, Bài nộp, Bảng điểm Rubric & Seed 4 Bộ Rubric chuẩn

As a giảng viên và hệ thống chấm bài,
I want lưu trữ bài tập, bài nộp đa lần thử và kết quả chấm theo một cấu trúc Rubric + `inline_annotations` thống nhất cho cả người chấm và AI,
So that mọi kết quả lịch sử, chấm tay và chấm AI đều tương thích 100% trên một nền dữ liệu duy nhất.

**Acceptance Criteria:**

**Given** tạo 4 bảng `rubrics`, `assignments`, `submissions`, `grades` theo đúng `data-model.md` (`NFR1`, `NFR4`)
**When** chạy migration và `db:seed`
**Then** 4 bộ Rubric chuẩn (`sentence`, `paragraph`, `vstep_task1`, `essay`) kèm danh sách tiêu chí, thang điểm và bộ mã lỗi chuẩn (`GR`, `VOC`, `COH`, `SP`, `TR`, `PUNC`, `REG`...) được nạp idempotent vào bảng `rubrics` (`NFR5`)
**And** module `src/lib/grading/rubric.ts` kiểm tra tính hợp lệ của `criteria_scores`, tự động tính `total_score`, kiểm tra offset hợp lệ cho `inline_annotations`, và vượt qua toàn bộ unit tests Vitest (`NFR8`)

### Story 3.2: Script Import Idempotent 8 Đợt Kết quả Tĩnh Cũ (`CK1-51`, `CH35`, `DH58A`)

As a giảng viên chuyển đổi từ GitHub Pages sang web-app mới,
I want chạy một script trích xuất dữ liệu từ 8 trang kết quả tĩnh cũ (`*-result-*.html`) nạp thẳng vào PostgreSQL mà không sinh dữ liệu trùng,
So that học viên các lớp `CK1-51`, `CH35`, `DH58A` xem lại được lịch sử điểm ngay trên `/my-results` và tôi không làm ảnh hưởng các trang cũ.

**Acceptance Criteria:**

**Given** bộ parser `src/lib/legacy/result-parser.ts` và script CLI `scripts/import-legacy-results.ts` (`FR23`)
**When** thực thi script đối với dữ liệu từ các trang `*-result-*.html`
**Then** hệ thống ánh xạ mỗi đợt chấm thành 1 `assignments` (khóa duy nhất theo `legacy_ref`), tạo/tái sử dụng `classes`, tài khoản học viên (`username` chuẩn hóa theo lớp + mã HV), `class_enrollments`, `submissions` (`attempt_no = 1`, `status = 'released'`) và `grades` (`grader_type = 'teacher'`, `is_released = true`)
**And** chạy lại script lần thứ 2 cho kết quả y hệt với `0` bản ghi bị nhân đôi (`NFR5`)
**And** các repo GitHub Pages cũ không bị sửa đổi (`NFR3`)
**And** unit tests Vitest kiểm chứng parser với mẫu HTML đại diện của cả 3 dạng kết quả (`Paragraph`, `Sentence Upgrade`, `VSTEP Task 1`) (`NFR8`)

### Story 3.3: Cổng Kết quả Học viên (`/my-results`), `AnnotatedEssayViewer` & Bản in PDF

As a học viên đã đăng nhập,
I want xem danh sách toàn bộ bài đã nộp và mở chi tiết bảng điểm Rubric, lỗi sai được highlight trực tiếp trên bài viết, bản viết lại mẫu và in phiếu điểm,
So that tôi hiểu rõ mình sai ở đâu và cần cải thiện tiêu chí nào mà không phải nhớ mật khẩu từng trang kết quả riêng lẻ.

**Acceptance Criteria:**

**Given** học viên truy cập `/my-results` (`FR11`, `UX-DR9`)
**When** trang tải dữ liệu từ server
**Then** hiển thị các thẻ tóm tắt (số bài hoàn thành, điểm trung bình, bài mới công bố) cùng danh sách bài làm của chính học viên đó, lọc được theo Lớp, Loại bài và Trạng thái (`Đang chờ chấm` / `Đã công bố`)
**And** học viên chỉ thấy điểm và nhận xét của các bản ghi `grades` có `is_released = true`; nếu truy cập URL `/my-results/[submissionId]` thuộc học viên khác, server trả về `403/404` (`FR12`, `NFR2`)

**Given** học viên mở chi tiết một bài đã công bố tại `/my-results/[submissionId]` (`FR12`, `FR13`, `UX-DR4`, `UX-DR7`)
**When** bấm hoặc chọn bằng bàn phím vào một cụm từ được tô màu lỗi trong `AnnotatedEssayViewer`
**Then** hiển thị popover/panel chi tiết gồm Mã lỗi (`errorCode`), giải thích (`comment`) và gợi ý sửa (`suggestion`)
**And** trang hiển thị đầy đủ bảng điểm từng tiêu chí Rubric, `Model Rewrite`, nhận xét tổng của giảng viên, và nút In / Lưu PDF sử dụng `@media print` loại bỏ sidebar/topbar gọn gàng

### Story 3.4: Vòng lặp Sửa bài (`Attempt 2+`) & So sánh Tiến bộ Điểm

As a học viên vừa nhận kết quả chấm chữa,
I want sửa lại bài viết ngay cạnh nhận xét cũ để nộp lần thử tiếp theo (`Attempt 2+`) và xem mức tăng điểm giữa các lần nộp,
So that tôi thực sự học được từ lỗi sai và thấy rõ sự tiến bộ của bản thân.

**Acceptance Criteria:**

**Given** một bài tập có `allow_revision = true` và học viên có `latestAttempt < max_attempts` (`FR14`, `UX-DR6`)
**When** học viên mở chi tiết bài đã công bố trên `/my-results/[submissionId]` và bấm "Nộp bản sửa (Attempt N+1)"
**Then** mở giao diện sửa bài hiển thị đối chiếu bản cũ kèm danh sách lỗi bên cạnh ô soạn thảo bản mới, cho phép nộp tạo bản ghi `submissions` mới (`attempt_no = previous + 1`, `status = 'submitted'`)
**And** nếu bài tập có `allow_revision = false` hoặc đã đạt `max_attempts`, nút nộp sửa không hiển thị và server từ chối mọi yêu cầu vượt giới hạn bằng HTTP `400/403`
**And** khi `Attempt 2+` được công bố điểm, màn hình chi tiết hiển thị bộ chuyển đổi giữa các lần nộp (`Attempt 1`, `Attempt 2`...) kèm nhãn chênh lệch điểm từng tiêu chí (`+0.5`, `+1.0`, v.v.) (`UX-DR6`)


---

## Epic 4: Cổng Chấm bài Giảng viên, Gắn lỗi Inline & Báo cáo Lớp

Giảng viên xử lý hàng đợi bài nộp tại `/teacher/grading`, chấm trên màn hình 2 cột có công cụ bôi đen gắn mã lỗi inline, lưu nháp hoặc công bố điểm 1 bài/cả lớp, và theo dõi phân bố điểm, xếp hạng lần 1, Top lỗi sai phổ biến (`Common Mistakes`) kèm xuất CSV tại `/teacher/reports`.

### Story 4.1: Quản lý Bài tập Lớp & Hàng đợi Chấm bài Tập trung (`/teacher/grading`)

As a giảng viên được phân công lớp hoặc `admin`,
I want tạo/mở/đóng bài tập cho lớp và xem hàng đợi tất cả bài nộp có lọc theo trạng thái và cờ cảnh báo,
So that tôi quản lý toàn bộ tiến độ chấm bài tại một nơi duy nhất thay vì mở từng trang `giao-vien.html` riêng lẻ.

**Acceptance Criteria:**

**Given** giảng viên đã đăng nhập truy cập `/teacher/grading` (`FR17`, `NFR2`)
**When** chọn lớp trong phạm vi phụ trách (kiểm tra `requireTeacherForClass`)
**Then** giảng viên có thể tạo/sửa/mở/đóng bài tập (`assignments`) gắn với bộ Rubric chuẩn, bật/tắt `allow_revision`, `max_attempts`, `strict_mode`, `block_paste`
**And** bảng hàng đợi liệt kê toàn bộ bài nộp kèm học viên, mã HV, `attempt_no`, số từ, thời gian nộp, trạng thái (`submitted`, `ai_graded`, `teacher_reviewed`, `released`) và huy hiệu cảnh báo `is_flagged`
**And** hỗ trợ lọc nhanh theo Lớp, Bài tập, Trạng thái, Chỉ bài có cờ cảnh báo (`is_flagged`), và nút "Chấm bài tiếp theo" nhảy thẳng tới bài chưa chấm kế tiếp (`UX-DR9`)

### Story 4.2: Màn hình Chấm 2 Cột (`InlineAnnotator`), Điểm Rubric, Lưu nháp & Công bố Hàng loạt

As a giảng viên chấm bài viết,
I want bôi đen trực tiếp từng cụm lỗi trên bài học viên để gắn mã lỗi và gợi ý sửa, nhập điểm từng tiêu chí Rubric tự cộng tổng, lưu nháp hoặc công bố hàng loạt cho cả lớp,
So that việc chấm chữa nhanh chóng, chuẩn hóa và thay thế hoàn toàn việc tạo trang kết quả HTML thủ công.

**Acceptance Criteria:**

**Given** giảng viên mở `/teacher/grading/[submissionId]` trong phạm vi lớp phụ trách (`FR18`, `FR19`, `UX-DR5`, `UX-DR6`)
**When** hiển thị bố cục chia 2 cột (Split View)
**Then** cột trái hiển thị đề bài, bộ chuyển đổi giữa các `Attempt` (nếu có bản sửa), thẻ cảnh báo `telemetry` (số lần rời tab / paste khi `is_flagged = true`), và văn bản bài làm hỗ trợ bôi đen bằng chuột để mở thanh công cụ gắn Mã lỗi (`GR`, `VOC`, `COH`, `SP`, `TR`...), giải thích và câu sửa gợi ý (lưu đúng định dạng `inline_annotations`, `NFR4`)
**And** cột phải hiển thị bảng điểm từng tiêu chí theo Rubric của bài tập tự động cộng tổng `total_score`, ô nhập `Model Rewrite`, nhận xét tổng quan, nút Lưu nháp (`is_released = false`, học viên chưa thấy) và nút Công bố điểm (Release) (`is_released = true`, ghi `released_at`) (`FR20`)
**And** tại `/teacher/grading`, nút Công bố hàng loạt (Batch Release) công bố toàn bộ các bài ở trạng thái `teacher_reviewed` của lớp/bài tập đang chọn trong một transaction duy nhất và cập nhật ngay sang `/my-results` của học viên (`FR20`)
**And** giảng viên không thể chấm hoặc công bố bài nộp của lớp không nằm trong `class_teachers` (server trả về HTTP `403`)

### Story 4.3: Báo cáo Lớp, Xếp hạng Lần 1, Common Mistakes & Xuất CSV (`/teacher/reports`)

As a giảng viên hoặc `admin`,
I want xem báo cáo tổng quan điểm số, tỷ lệ nộp bài, bảng xếp hạng lần nộp đầu tiên, Top lỗi sai phổ biến nhất của lớp và xuất file CSV,
So that tôi nắm bắt điểm yếu chung của lớp để chữa bài trên lớp và lưu hồ sơ điểm nhanh chóng.

**Acceptance Criteria:**

**Given** module `src/lib/grading/analytics.ts` tổng hợp số liệu từ `class_enrollments`, `submissions` và `grades` (`FR21`, `NFR8`)
**When** giảng viên chọn Lớp và Bài tập tại `/teacher/reports`
**Then** hiển thị: (1) Tỷ lệ nộp bài so với sĩ số lớp, (2) Biểu đồ phân bố điểm theo dải thang Rubric, (3) Bảng xếp hạng lần nộp đầu tiên (`attempt_no = 1`), và (4) Bảng Top lỗi sai phổ biến (`Common Mistakes`) xếp hạng theo tần suất `errorCode` trong `inline_annotations` kèm ví dụ lỗi trích từ lớp
**And** bấm "Xuất CSV" tải xuống file CSV UTF-8 (có BOM mở chuẩn trong Excel) chứa đầy đủ mã HV, họ tên, lớp, điểm từng tiêu chí, tổng điểm, số lần nộp và trạng thái công bố (`FR22`)
**And** unit tests Vitest kiểm chứng tính chính xác của bộ tổng hợp phân bố điểm, xếp hạng lần 1, đếm tần suất `Common Mistakes` và bộ xuất CSV có ký tự đặc biệt/dấu phẩy tiếng Việt (`NFR8`)


---

## Epic 5: Writing Studio Hợp nhất & Chấm chữa AI phía Server

Học viên học lý thuyết viết có bật/tắt tô màu mệnh đề (`/writing/guides`), luyện viết bấm giờ trên 1 engine cho cả 5 chế độ có autosave, tự nộp và `strict_mode` telemetry, đồng thời nhận tiền chấm AI phía server theo chuẩn Rubric (mặc định Gemini, đổi được OpenAI/Claude, có quota ngày theo lớp).

### Story 5.1: Trung tâm Lý thuyết Viết Hợp nhất (`/writing/guides`) & Tô màu Mệnh đề

As a học viên học viết tiếng Anh học thuật và VSTEP,
I want đọc toàn bộ tài liệu hướng dẫn viết trong một trình đọc thống nhất có nút bật/tắt tô màu mệnh đề và khung cấu trúc chuẩn,
So that tôi nắm vững khung câu, khung đoạn 8 phần và 6 dạng bài luận mà không phải nhảy qua lại giữa 5 trang tĩnh rời rạc.

**Acceptance Criteria:**

**Given** dữ liệu có cấu trúc cho 5 bộ tài liệu lý thuyết (`VSTEP Writing B1–B2`, `Academic Writing Handbook`, `Sentences & Paragraphs`, `9 Academic Paragraph Types`, `Essays Step-by-Step`) (`FR25`)
**When** người dùng truy cập `/writing/guides` và chọn một chuyên đề (`/writing/guides/[slug]`)
**Then** trang hiển thị mục lục điều hướng từng bước, khung cấu trúc (khung 8-slot Paragraph, 6 dạng Essay, mẫu Email VSTEP Task 1) và bài mẫu phân tích
**And** nút bật/tắt Tô màu mệnh đề & chức năng câu (`ClauseHighlighter`) làm nổi bật rõ ràng Topic Sentence, Supporting Idea, Example, Complex Clause, Linking Device kèm bảng chú giải màu dễ đọc ở cả Light và Dark mode (`UX-DR8`)
**And** các hướng dẫn đánh dấu `is_public = true` cho phép khách xem tự do, còn bài hướng dẫn theo lớp yêu cầu đăng nhập đúng lớp (`FR9`, `FR10`)

### Story 5.2: Phòng Luyện Viết Bấm giờ 5 Chế độ (`/writing/practice`), Autosave & `strict_mode` Telemetry

As a học viên luyện viết theo lớp hoặc tự luyện,
I want làm bài viết bấm giờ ở cả 5 chế độ trên cùng một không gian tập trung có tự động lưu nháp và tự nộp khi hết giờ,
So that tôi rèn áp lực thời gian thi thật mà không lo mất bài khi rớt mạng hay tải lại trang.

**Acceptance Criteria:**

**Given** một Writing Practice Engine điều khiển bằng cấu hình JSON cho 5 chế độ (`Sentence Upgrade`, `VSTEP Task 1` 7 bước/20′, `Paragraph` 4 bước/55′, `Essay` 4 bước/85′, `Life Pre-Int HP1–HP4`) (`FR26`, `UX-DR8`)
**When** học viên mở bài tập tại `/writing/practice/[assignmentId]` và bắt đầu làm bài
**Then** giao diện hiển thị đề bài, đồng hồ đếm ngược từng bước, bộ đếm từ trực tiếp, và tự động lưu nháp (`status = 'draft'`) vào bảng `submissions` có chỉ báo trạng thái lưu ("Đã lưu lúc HH:MM"); khi tải lại trang bài viết và thời gian còn lại được khôi phục nguyên vẹn (`NFR6`)
**And** khi hết thời gian hoặc học viên bấm Nộp bài, hệ thống chốt bản ghi `submissions` sang `status = 'submitted'` kèm `word_count` và `duration_sec`, lập tức hiển thị trong `/teacher/grading`
**And** khi bài tập bật `strict_mode = true` (`FR27`), hiển thị dải thông báo minh bạch chế độ kiểm tra, ghi nhận `tabSwitches` và `pasteEvents` vào `submissions.telemetry`, tự động gắn `is_flagged = true` nếu vượt ngưỡng, và chặn dán văn bản từ ngoài vào nếu `block_paste = true`

### Story 5.3: Chấm chữa AI Đa Nhà cung cấp phía Server (`/api/ai/grade`) & Hạn mức Quota theo Lớp

As a học viên và giảng viên,
I want bài viết được tiền chấm tự động phía server theo đúng Rubric và bộ mã lỗi của khóa học với nhà cung cấp AI linh hoạt và giới hạn lượt dùng theo ngày,
So that học viên nhận phản hồi nhanh, giảng viên giảm tải chấm sơ bộ trong `/teacher/grading`, và chi phí API luôn nằm trong kiểm soát.

**Acceptance Criteria:**

**Given** bảng `ai_usage_logs` (`id`, `user_id`, `class_id`, `provider`, `model`, `tokens_used`, `created_at`) và lớp adapter `src/lib/ai/provider.ts` hỗ trợ `GeminiProvider` (mặc định), `OpenAIProvider`, `AnthropicProvider` chọn qua `AI_PROVIDER` (`FR28`, `NFR2`)
**When** gọi `POST /api/ai/grade` từ phía server cho một `submissionId` hợp lệ
**Then** server đọc đúng `rubric` & `error_codes` của bài tập, gọi AI bằng API key chỉ tồn tại trên server, xác thực đầu ra JSON bằng `zod` khớp 100% cấu trúc `grades` (`criteria_scores`, `inline_annotations`, `model_rewrite`, `overall_feedback`, `NFR4`), và lưu bản ghi `grades` (`grader_type = 'ai'`)
**And** nếu bài tập ở chế độ tự luyện cho phép công bố tức thì thì đặt `is_released = true` để học viên xem ngay trên `/my-results`; nếu ở chế độ giảng viên duyệt thì giữ `is_released = false` và chuyển bài nộp sang `status = 'ai_graded'` xuất hiện ngay trong `/teacher/grading`
**And** đối với tài khoản `student`, server kiểm tra số lượt trong ngày hiện tại từ `ai_usage_logs` so với `classes.ai_daily_quota` (mặc định `5`); vượt hạn mức trả về HTTP `429 Too Many Requests` kèm thông báo song ngữ VI/EN; tài khoản `teacher`/`admin` không bị giới hạn quota
**And** khi nhà cung cấp AI lỗi hoặc timeout, server trả về lỗi có cấu trúc an toàn mà không làm mất bài nộp của học viên (`NFR6`)
**And** unit tests Vitest kiểm chứng `zod` output parser, chuyển đổi provider mock và logic giới hạn quota ngày (`NFR8`)
