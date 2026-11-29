# Kế hoạch Triển khai Web-App: LEVIENLANHUONG.COM (Đã đồng bộ `decisions.md`)

> [!IMPORTANT]
> Kế hoạch này đã được cập nhật đồng bộ **100% với 16 quyết định (`D01–D16`)** đã chốt trong `decisions.md`:
> - **Stack:** `Next.js App Router + TypeScript + Tailwind CSS (shadcn/ui) + Drizzle ORM + Better Auth`
> - **Database:** **PostgreSQL local qua Docker Compose** ngay bây giờ → chuyển lên **Supabase Postgres** sau này chỉ bằng cách đổi `DATABASE_URL` (`D06`, `D07`).
> - **Deploy & Media:** **Vercel** (web app Node.js runtime) + **Cloudflare** (DNS + R2 cho media) (`D04`, `D16`).
> - **Auth & RBAC:** Google OAuth + Email/Password + Username/Password (`D02`), hỗ trợ cả tự đăng ký + Join Code và Import CSV (`D08`), Hybrid Public/Private (`D09`), Đa Giảng viên `admin` + `teacher` theo lớp + `student` (`D10`).
> - **Thứ tự triển khai:** **Giai đoạn 1** (App Shell + Cổng Kết quả & Giảng viên + Import 8 đợt kết quả cũ) → **Giai đoạn 2** (Writing Studio + AI Marking đa nhà cung cấp mặc định Gemini + `strict_mode`).

---

## 1. Kiến trúc Dự án & Thư mục Mã nguồn

Khởi tạo dự án tại `/Users/Super/EnglishMaterials`:

```text
/Users/Super/EnglishMaterials/
├── docker-compose.yml               # PostgreSQL 16 local (D06, D07)
├── decisions.md                     # Hồ sơ 16 quyết định đối chiếu (D01–D16)
├── drizzle.config.ts                # Drizzle Kit migrations & studio
├── src/
│   ├── app/
│   │   ├── (auth)/                  # /login (Google + Email/Username), /register
│   │   ├── (portal)/                # Unified App Shell (Sidebar + Topbar + VI/EN + Light/Dark)
│   │   │   ├── page.tsx             # Trang chủ (Hybrid: khách thấy khóa mở, user thấy dashboard)
│   │   │   ├── my-results/          # Cổng Kết quả Học viên + Chi tiết Highlight + So sánh Attempt
│   │   │   ├── teacher/             # Cổng Giảng viên (Classes, CSV Import, Grading Split-View, Reports)
│   │   │   ├── writing/             # [GĐ 2] Guides + Timed Practice Engine + AI Check
│   │   │   ├── courses/             # Danh mục khóa học & cầu nối tài nguyên hiện có
│   │   │   └── profile/             # Hồ sơ cá nhân, đổi mật khẩu, nhập Join Code lớp
│   │   └── api/
│   │       ├── auth/[...all]/       # Better Auth handler (Google + Email + Username plugin)
│   │       ├── classes/             # Join class, CSV import học viên, phân công giảng viên
│   │       ├── grading/             # Lưu điểm Rubric, Inline Annotations, Release 1 bài / cả lớp
│   │       ├── reports/             # Báo cáo lớp, Common Mistakes, Export CSV
│   │       └── ai/grade/            # [GĐ 2] Multi-provider AI Marking (Gemini default) + Rate-limit
│   ├── components/
│   │   ├── ui/                      # shadcn/ui primitives (tím-vàng học thuật, Light default + Dark)
│   │   ├── shell/                   # AppSidebar, AppTopbar, LanguageToggle (VI default/EN), ThemeToggle
│   │   ├── grading/                 # RubricScoreCard, InlineAnnotator, AnnotatedEssayViewer, AttemptDiff
│   │   └── writing/                 # [GĐ 2] StepTimer, ClauseHighlighter, TelemetryGuard (strict_mode)
│   ├── db/
│   │   ├── index.ts                 # Drizzle + Postgres Pool (chỉ đổi DATABASE_URL khi lên Supabase)
│   │   ├── schema/
│   │   │   ├── auth.ts              # Bảng chuẩn Better Auth (user, session, account, verification)
│   │   │   └── lms.ts               # Bảng LMS (courses, classes, class_teachers, enrollments, rubrics, assignments, submissions, grades, ai_usage_logs)
│   │   └── seed.ts                  # Seed tài khoản demo (admin, teacher, student), khóa học & 4 bộ Rubric
│   ├── lib/
│   │   ├── auth/                    # Better Auth config + server RBAC helpers (requireSession, requireTeacherForClass)
│   │   ├── grading/                 # Pure functions: tính điểm Rubric, chuẩn hóa Error Codes, phân tích Common Mistakes
│   │   ├── i18n/                    # Từ điển VI (mặc định) / EN đồng bộ toàn giao diện
│   │   └── legacy/                  # Parser trích xuất dữ liệu từ 8 trang *-result-*.html
│   └── types/                       # Shared TypeScript contracts
├── scripts/
│   └── import-legacy-results.ts     # Script nạp 8 đợt kết quả tĩnh (CK1-51, CH35, DH58A) vào DB
└── tests/                           # Vitest unit & service tests
```

---

## 2. Thiết kế Cơ sở Dữ liệu (Drizzle ORM — Chuẩn PostgreSQL)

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
```

### Các bảng nghiệp vụ chính (`src/db/schema/lms.ts`)
1. **`users` (mở rộng từ Better Auth):** `id`, `name`, `email`, `username (unique)`, `role ('student' | 'teacher' | 'admin')`, `student_code`, `preferred_lang ('vi' | 'en')`, `must_change_password`.
2. **`courses`:** `id`, `slug` (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), `title_vi`, `title_en`, `level`, `is_public` (`D09`), `sort_order`.
3. **`classes`:** `id`, `course_id`, `code` (`CK1-51`, `CH-35`, `DH58A`), `name`, `join_code (unique)`, `term`, `ai_daily_quota` (mặc định `5`, `D13`), `is_active`.
4. **`class_teachers` (`D10`):** `class_id`, `teacher_id`, `assigned_at` — cho phép 1 lớp có nhiều giảng viên và mỗi giảng viên chỉ truy cập lớp mình phụ trách (`admin` thấy tất cả).
5. **`class_enrollments` (`D08`):** `id`, `class_id`, `user_id`, `student_code_in_class` (`HV07`), `status`, `joined_at`.
6. **`rubrics`:** `id`, `code` (`sentence`, `paragraph`, `vstep_task1`, `essay`), `title`, `max_score`, `criteria (jsonb)`, `error_codes (jsonb)`, `ai_system_prompt`.
7. **`assignments`:** `id`, `course_id`, `class_id`, `rubric_id`, `module_type`, `title`, `prompt_config (jsonb)`, `time_limit_sec`, `allow_revision (boolean)` (`D12`), `max_attempts (int)`, `strict_mode (boolean)` (`D14`), `block_paste (boolean)`, `status ('draft' | 'open' | 'closed')`, `legacy_ref`.
8. **`submissions`:** `id`, `assignment_id`, `student_id`, `class_id`, `attempt_no` (`D12`), `content (jsonb)`, `word_count`, `duration_sec`, `telemetry (jsonb: tab_switches, paste_events)` (`D14`), `is_flagged (boolean)`, `status ('draft' | 'submitted' | 'ai_graded' | 'teacher_reviewed' | 'released')`, `submitted_at`.
9. **`grades` (`D12`):** `id`, `submission_id`, `grader_type ('ai' | 'teacher')`, `grader_id`, `total_score`, `max_score`, `criteria_scores (jsonb)`, `inline_annotations (jsonb: [{start, end, quote, errorCode, comment, suggestion}])`, `model_rewrite (text)`, `overall_feedback (text)`, `is_released (boolean)`, `released_at`.
10. **`ai_usage_logs` (`D13`):** `id`, `user_id`, `class_id`, `provider`, `model`, `tokens_used`, `created_at` — kiểm soát hạn mức ngày/học viên.

---

## 3. Chi tiết Thực thi Giai đoạn 1: App Shell + Cổng Kết quả & Giảng viên

### Bước 1.1 — Hạ tầng Local, Design System & App Shell
- Khởi tạo dự án Next.js App Router + TypeScript + Tailwind CSS + `shadcn/ui` + `Vitest`.
- Tạo `docker-compose.yml` chạy PostgreSQL 16 cục bộ, cấu hình `Drizzle ORM` + migrations + `db:seed`.
- Thiết kế **Design System tím-vàng học thuật (`LEVIENLANHUONG.COM`)**:
  - **Light mode mặc định** + nút chuyển **Dark mode** (`D15`).
  - **Tiếng Việt mặc định** + nút chuyển **VI / EN** tức thì lưu theo phiên/hồ sơ (`D15`).
  - App Shell responsive: Sidebar thu gọn theo vai trò (`Khách` / `Học viên` / `Giảng viên` / `Admin`) + Topbar thống nhất.

### Bước 1.2 — Better Auth (3 cách đăng nhập) & Onboarding Lớp
- Cấu hình **Better Auth** với plugin `username` + `emailAndPassword` + `Google OAuth` (`D02`, `D07`).
- Trang `/login`, `/register`, `/profile`:
  - Hỗ trợ nhập Email **hoặc** Username + Password, hoặc bấm *Tiếp tục với Google*.
  - Học viên nhập **Join Code** + mã học viên (`HV07`) để vào lớp (`D08`).
- Middleware & Server Guards thực thi **Hybrid Public/Private (`D09`)** và **RBAC Đa Giảng viên (`D10`)**.

### Bước 1.3 — Cổng Kết quả Học viên (`/my-results`)
- Danh sách tất cả bài nộp & kết quả theo Lớp / Khóa / Loại bài, hiển thị lịch sử nhiều lần nộp (`Attempt 1`, `Attempt 2+`) và mũi tên tiến bộ điểm (`D12`).
- Trang chi tiết (`/my-results/[submissionId]`):
  - **Bảng điểm Rubric** (4–5 tiêu chí + thanh điểm + nhận xét).
  - **`AnnotatedEssayViewer`:** Hiển thị bài viết của học viên có bôi màu inline theo `error_codes`, bấm vào từng cụm lỗi để xem giải thích & gợi ý sửa (`D12`).
  - **Bản viết lại mẫu (`Model Rewrite`)** & **Nhận xét tổng của Giảng viên**.
  - Nút so sánh nhanh với lần nộp trước (nếu có Revision) & nút nộp bản sửa (`Attempt + 1`) khi bài tập bật `allow_revision`.

### Bước 1.4 — Cổng Giảng viên tập trung (`/teacher`)
- **Quản lý Lớp & Học viên (`/teacher/classes`):**
  - Tạo lớp, tạo/đổi Join Code, gán Giảng viên phụ trách (`admin` quản lý `class_teachers`, `D10`).
  - **Import CSV danh sách lớp (`D08`):** Parse file CSV (`full_name, student_code, username, email?`), sinh mật khẩu tạm, tạo tài khoản + ghi danh hàng loạt và cho phép tải xuống bảng thông tin đăng nhập để phát cho lớp.
- **Hàng đợi Chấm bài & Split-View Annotator (`/teacher/grading`):**
  - Lọc theo Lớp / Bài tập / Trạng thái / Cờ cảnh báo (`flagged`).
  - **Màn hình chấm 2 cột (`/teacher/grading/[submissionId]`):**
    - Cột trái: Bài làm của học viên + **công cụ bôi đen văn bản gắn Mã lỗi (`GR`, `VOC`, `COH`, `SP`...), giải thích và câu sửa gợi ý** (`D12`), kèm cảnh báo `telemetry` nếu có (`D14`).
    - Cột phải: Chấm điểm từng tiêu chí Rubric (tự tính tổng), ô nhập `Model Rewrite`, nhận xét chung, nút **Lưu nháp** và **Công bố điểm (Release)**.
  - Hỗ trợ **Công bố điểm hàng loạt** cho cả lớp bằng 1 cú bấm.
- **Báo cáo Lớp & Lỗi sai phổ biến (`/teacher/reports`):**
  - Biểu đồ phân bố điểm, tỷ lệ nộp bài, bảng xếp hạng lần nộp đầu tiên, thống kê **Top Error Codes hay mắc nhất của lớp** và nút **Xuất CSV**.
- **Hub Khóa học (`/courses`):** Danh mục lọc tìm toàn bộ tài nguyên (CK1, CH, Life Pre-Int, IELTS, Speaking) — hiển thị công khai các mục `is_public = true` (`D09`) và điều hướng mượt về các tài liệu cũ trong thời gian chuyển đổi.

### Bước 1.5 — Script Import 8 đợt Kết quả Cũ (`D11`)
- Xây dựng `src/lib/legacy/result-parser.ts` + `scripts/import-legacy-results.ts` trích xuất dữ liệu thực từ 8 trang `*-result-*.html` (`CK1-51`, `CH35`, `DH58A`) và nạp idempotent vào PostgreSQL (`classes`, `assignments`, `submissions`, `grades`), để toàn bộ Cổng Kết quả & Báo cáo Lớp chạy ngay trên dữ liệu thật.

---

## 4. Chi tiết Thực thi Giai đoạn 2: Writing Studio & AI Marking (Tiếp nối ngay sau GĐ 1)

1. **Trung tâm Lý thuyết Viết (`/writing/guides`):**
   - Engine hiển thị bài hướng dẫn viết từng bước (có nút bật/tắt tô màu mệnh đề/chức năng câu, khung 8-slot Paragraph, 6 dạng Essay, VSTEP Task 1/2).
2. **Phòng Luyện Viết Bấm giờ Hợp nhất (`/writing/practice`):**
   - 1 Engine điều khiển bằng JSON cho cả 5 chế độ (`Sentence Upgrade`, `VSTEP Task 1`, `Paragraph`, `Essay`, `Life Pre-Int HP1–HP4`).
   - Đồng hồ bấm giờ từng bước, tự lưu nháp (`autosave`), tự nộp khi hết giờ, và **`TelemetryGuard` cho `strict_mode`** (`D14`: đếm rời tab, log sự kiện paste, tùy chọn chặn paste).
3. **Server-side AI Marking Pipeline (`/api/ai/grade`, `D13`):**
   - Interface đa nhà cung cấp (`GeminiProvider` mặc định + `OpenAIProvider` + `AnthropicProvider`, chọn qua `AI_PROVIDER` trong `.env`).
   - Kiểm tra session, quyền lớp và hạn mức `ai_daily_quota` qua `ai_usage_logs`.
   - Trả về đúng cấu trúc `grades` (`criteria_scores`, `inline_annotations`, `model_rewrite`, `overall_feedback`) để hiển thị đồng nhất trên `AnnotatedEssayViewer` và `Teacher Grading Queue`.

---

## 5. Kế hoạch Kiểm chứng (Verification Plan)

1. **Automated Tests (`npx vitest run --reporter=verbose`):**
   - Unit tests cho tính điểm Rubric, tổng hợp Common Mistakes, validate `inline_annotations`, kiểm tra RBAC (`admin` vs `teacher` theo lớp vs `student`), parser CSV Import, parser kết quả cũ (`result-parser.ts`), và AI quota/rate-limiter.
2. **Database & Type Safety:**
   - Khởi chạy `docker compose up -d` → `drizzle-kit push` / migrate → `db:seed` thành công trên PostgreSQL local.
   - `npx tsc --noEmit` và `npm run build` hoàn toàn không lỗi.
3. **End-to-End Verification trên trình duyệt:**
   - Kiểm chứng luồng đầy đủ: Khách xem trang công khai → Đăng nhập Admin/Teacher → Tạo lớp + Import CSV → Chấm bài bằng Inline Annotator + Release → Đăng nhập Học viên bằng Username/Password → Xem điểm, Highlight lỗi & Nộp Revision → Kiểm tra Dark/Light mode & VI/EN.
