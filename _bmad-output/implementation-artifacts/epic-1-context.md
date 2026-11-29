# Epic 1 Context: Nền tảng Cổng học tập, Xác thực cá nhân & Course Hub

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Xây dựng nền tảng ứng dụng web thống nhất cho `LEVIENLANHUONG.COM` nhằm hợp nhất hệ sinh thái học liệu hiện đang phân mảnh, cung cấp khung giao diện Tím–Vàng học thuật nhất quán (song ngữ `vi`/`en`, `light`/`dark`), hệ thống xác thực tài khoản cá nhân đa phương thức, kiểm soát truy cập phía server theo vai trò (Hybrid Public/Private + RBAC) và Course Hub `/courses` kết nối mượt mà các tài nguyên cũ trong giai đoạn chuyển đổi.

## Stories

- Story 1.1: Khởi tạo dự án Next.js, PostgreSQL Local & App Shell Song ngữ Tím–Vàng
- Story 1.2: Xác thực Tài khoản cá nhân (Google, Email & Username) và Hồ sơ Người dùng
- Story 1.3: Kiểm soát Truy cập Phía Server (Hybrid Public/Private & RBAC Guards)
- Story 1.4: Trang chủ Theo vai trò & Course Hub (`/courses`) kết nối Tài nguyên Cũ

## Requirements & Constraints

- **Unified App Shell & Personalization:** Một khung giao diện duy nhất (Sidebar thu gọn trên Desktop / Drawer trên Mobile + Sticky Topbar) thích ứng theo vai trò (`Guest`, `Student`, `Teacher`, `Admin`). Mặc định ngôn ngữ Tiếng Việt (`vi`) với nút chuyển `VI / EN` tức thì không mất trạng thái trang (nội dung học liệu tiếng Anh giữ nguyên tiếng Anh); mặc định Light mode với nút chuyển Dark mode lưu bền vững qua lần tải lại trang.
- **Personal Authentication & Profile:** Hỗ trợ đăng ký/đăng nhập qua Google OAuth, Email + Password, và Username + Password (xử lý phía server qua Better Auth `username` plugin, không bao giờ lộ email ra client). Hồ sơ `/profile` cho phép cập nhật thông tin, `preferred_lang`, đổi mật khẩu và xử lý cờ `must_change_password`.
- **Hybrid Public/Private & Server-side RBAC:** Khách chưa đăng nhập duyệt được trang chủ, danh mục khóa học và tài liệu `is_public = true`. Mọi route/API riêng tư (`/my-results`, `/teacher/*`) bảo vệ hoàn toàn phía server (`requireSession`, `requireRole`, `canAccessClass`): chưa đăng nhập chuyển hướng `/login` (hoặc HTTP `401` cho API), sai vai trò trả về HTTP `403`. Tuyệt đối không dùng mật khẩu tĩnh phía client.
- **Course Hub & Zero Disruption:** `/courses` cho phép tìm kiếm/lọc khóa học (`ck1`, `ch`, `life-pre`, `ielts`, `writing`, `speaking`), mở tài nguyên GitHub Pages cũ ở tab mới mà không thay đổi hay làm gián đoạn các repo cũ và các Supabase RPC hiện hành.
- **PostgreSQL Portability & Deployment:** Sử dụng Drizzle ORM với tính năng PostgreSQL chuẩn trên Docker Compose PostgreSQL 16 local để khi chuyển lên Supabase Cloud chỉ đổi `DATABASE_URL` mà không viết lại schema/auth/query. Chạy trên Next.js App Router Node.js runtime hướng tới Vercel.
- **Quality Gates:** Idempotent seeding; mọi logic cốt lõi có kiểm thử Vitest (`npx vitest run --reporter=verbose`), kiểm tra kiểu nghiêm ngặt (`npx tsc --noEmit`) và `npm run build` đều PASS.

## Technical Decisions

- **Stack:** Next.js App Router + TypeScript strict + Tailwind CSS + `shadcn/ui` + `lucide-react` + Drizzle ORM (`pg`) + Better Auth + Vitest.
- **Database & Schema:** Bảng Better Auth (`user` mở rộng với `username`, `role`, `student_code`, `preferred_lang`, `must_change_password`; `session`, `account`, `verification`) và bảng `courses` (`id`, `slug`, `title_vi`, `title_en`, `level`, `is_public`, `sort_order`).
- **Route Groups:** `(auth)` cho `/login`, `/register`; `(portal)` cho `/`, `/courses`, `/profile`, `/my-results`, `/teacher/*`; `api` cho `/api/auth/[...all]` và `/api/health`.
- **Environment Contract (`.env.example`):** `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `AI_PROVIDER`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`.

## UX & Interaction Patterns

- **Brand Tokens:** Bảng màu Tím–Vàng học thuật (`LEVIENLANHUONG.COM`) đạt độ tương phản WCAG AA trên cả Light mode (mặc định) và Dark mode.
- **Navigation Shell:** Sticky Topbar chứa ngữ cảnh trang/breadcrumb, nút chuyển `VI / EN`, nút chuyển `Light / Dark` và menu người dùng; Sidebar nhóm điều hướng theo vai trò.
- **States:** Thống nhất skeleton loaders, empty states và thông báo lỗi/toast song ngữ VI/EN.

## Cross-Story Dependencies

- Story 1.1 thiết lập dự án Next.js, Docker PostgreSQL, Drizzle client, design tokens, i18n, theme và App Shell làm nền tảng cho toàn bộ các story sau.
- Story 1.2 xây dựng Better Auth và bảng `user` mở rộng mà Story 1.3 dùng để áp dụng server-side RBAC guards và ẩn/hiện menu theo vai trò.
- Story 1.4 sử dụng App Shell (1.1), trạng thái phiên/vai trò (1.2–1.3) và bảng `courses` để hiển thị trang chủ theo vai trò và Course Hub `/courses`.
