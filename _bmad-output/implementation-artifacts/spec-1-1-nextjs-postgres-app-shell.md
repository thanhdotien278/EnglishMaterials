---
title: 'Story 1.1: Khởi tạo dự án Next.js, PostgreSQL Local & App Shell Song ngữ Tím–Vàng'
type: 'feature'
created: '2026-11-29'
baseline_commit: 'NO_VCS'
status: 'done'
route: 'full'
route_source: 'pinned'
review: 'thorough'
review_source: 'auto'
lenses_ran: ['blind-hunter', 'edge-case-hunter', 'verification-gap', 'intent-alignment']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
  - '{project-root}/_bmad-output/specs/spec-english-materials-lms/stack.md'
  - '{project-root}/decisions.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `/Users/Super/EnglishMaterials` hiện chỉ có tài liệu đặc tả, chưa có codebase Next.js, kết nối PostgreSQL cục bộ hay khung giao diện thống nhất cho `EnglishMaterials`.

**Approach:** Khởi tạo Next.js App Router (TypeScript strict, Tailwind CSS, `shadcn/ui`, Drizzle ORM, Vitest) kết nối PostgreSQL 16 local qua Docker Compose bằng `DATABASE_URL`, cùng Unified App Shell Tím–Vàng hỗ trợ đổi `VI / EN` tức thì và `Light / Dark` bền vững.

## Boundaries & Constraints

**Always:**
- Dùng chuẩn PostgreSQL thuần qua `drizzle-orm/node-postgres` + `pg` (`DATABASE_URL` duy nhất) để chuyển Supabase Cloud không phải sửa mã.
- Map PostgreSQL container mặc định `127.0.0.1:${POSTGRES_PORT:-5433}:5432` để tránh xung đột với container PostgreSQL local khác đang chiếm cổng `5432`.
- Bảo đảm bảng màu Tím–Vàng học thuật đạt chuẩn tương phản WCAG AA ở cả Light mode (mặc định) và Dark mode.
- Mặc định Tiếng Việt (`vi`); bấm `VI / EN` cập nhật tức thì nhãn UI mà không reload trang hay mất state; nội dung học tiếng Anh giữ nguyên tiếng Anh.
- Lưu `Light / Dark` bền vững qua reload, không bị flash sai theme khi hydrate.
- Pass cả 3 lệnh: `npx tsc --noEmit`, `npx vitest run --reporter=verbose`, `npm run build`.

**Never:**
- Không cài Better Auth, bảng `user`/`session`, `/login`, `/register`, `/profile` (Story 1.2).
- Không cài RBAC middleware hay route protection (Story 1.3).
- Không tạo bảng `courses` hay seed danh mục khóa học đầy đủ (Story 1.4).
- Không dùng tính năng riêng của Supabase hoặc lộ `DATABASE_URL`/secret ra client hay `/api/health`.
- Không sửa tài liệu sẵn có (`decisions.md`, `docs/`, `_bmad/`, `_bmad-output/`).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| DB health check OK | Postgres chạy, `DATABASE_URL` hợp lệ; `GET /api/health` | HTTP `200`, `{ status: "ok", database: "connected" }` | Không có lỗi |
| DB health check lỗi | DB dừng hoặc `DATABASE_URL` sai/thiếu; `GET /api/health` | HTTP `503`, `{ status: "error", database: "disconnected" }` | Không lộ connection string / stack trace |
| Đổi ngôn ngữ `VI / EN` | Mặc định `vi`; có state tạm trên trang rồi đổi `vi -> en -> vi` | Nhãn Sidebar/Topbar/Trang đổi tức thì, đồng bộ `<html lang>`, lưu `localStorage`, giữ nguyên state | `localStorage` lỗi/lạ fallback `vi` |
| Đổi theme `Light / Dark` | Mặc định `light`; bấm đổi `dark` rồi reload | Class `dark` giữ nguyên sau reload, token WCAG AA áp dụng đúng | `localStorage` trống/lỗi fallback `light` |
| Responsive App Shell | Desktop (`>=1024px`) và Mobile (`<1024px`) | Desktop thu gọn/mở Sidebar; Mobile mở/đóng Drawer kèm backdrop & phím `Escape` | Không tràn ngang (`overflow-x`) |
| Điều hướng theo vai trò | `getNavGroupsForRole(role)` với `guest`, `student`, `teacher`, `admin` | Trả về đúng nhóm mục công khai/vai trò tương ứng | Vai trò lạ fallback `guest` |

</frozen-after-approval>

## Code Map

- `/Users/Super/EnglishMaterials` -- Workspace greenfield (chưa có `package.json`, `src/`, `.git`); khởi tạo file trực tiếp tại chỗ thay cho `create-next-app .`.
- `decisions.md`, `_bmad-output/specs/spec-english-materials-lms/stack.md` -- Chuẩn kiến trúc tham chiếu (chỉ đọc).
- `_bmad-output/implementation-artifacts/epic-1-context.md` -- Ngữ cảnh Epic 1 đã tổng hợp.
- Docker host -- cổng `5432` có thể đang bị container PostgreSQL local khác giữ; dùng `5433` mặc định.

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.gitignore`, `.env.example` -- Khởi tạo Next.js App Router (Node.js runtime), TypeScript strict, Tailwind CSS v4, `lucide-react`, `next-themes`, `drizzle-orm`, `pg`, `drizzle-kit`, `vitest`, `@testing-library/react`, `jsdom` -- Nền tảng build, test và env theo `stack.md`.
- [x] `docker-compose.yml`, `drizzle.config.ts`, `src/db/schema/index.ts`, `src/db/index.ts`, `src/app/api/health/route.ts` -- Postgres 16 local (cổng `5433`, volume bền vững, healthcheck), `pg.Pool` singleton theo `DATABASE_URL`, `checkDatabaseConnection()`, và `GET /api/health` -- Xác minh kết nối PostgreSQL thuần (`NFR1`).
- [x] `src/app/globals.css`, `src/components/ui/` (`button.tsx`, `badge.tsx`, `skeleton.tsx`, `state-feedback.tsx`), `src/lib/utils.ts` -- Design tokens Tím–Vàng WCAG AA cho Light/Dark cùng primitive UI và trạng thái Loading/Empty/Error (`UX-DR1`, `UX-DR9`).
- [x] `src/lib/i18n/messages.ts`, `src/components/providers/` (`language-provider.tsx`, `theme-provider.tsx`, `app-providers.tsx`) -- Từ điển `vi`/`en` đồng bộ kiểu, `LanguageProvider` (`vi` mặc định, `localStorage`, `<html lang>`), và `ThemeProvider` (`next-themes`, `defaultTheme="light"`, `enableSystem={false}`) -- Đáp ứng `FR2`, `FR3`.
- [x] `src/lib/navigation.ts`, `src/components/shell/` (`app-shell.tsx`, `app-sidebar.tsx`, `app-topbar.tsx`, `language-toggle.tsx`, `theme-toggle.tsx`), `src/app/layout.tsx`, `src/app/(portal)/layout.tsx`, `src/app/(portal)/page.tsx` -- Unified App Shell (Sidebar thu gọn Desktop + Drawer Mobile + Sticky Topbar với breadcrumb, `VI/EN`, `Light/Dark`) và trang chủ mẫu song ngữ -- Đáp ứng `FR1`, `UX-DR2`.
- [x] `tests/i18n-and-navigation.test.ts`, `tests/db-health.test.ts`, `tests/app-shell.test.tsx` -- Unit/component tests Vitest phủ đủ I/O Matrix (khóa từ điển, fallback locale/role, `checkDatabaseConnection` & `/api/health`, giữ state khi đổi `VI/EN`, toggle `Light/Dark` và sidebar/drawer) -- Đáp ứng `NFR8`.

**Acceptance Criteria:**
- Given `docker compose up -d` chạy Postgres 16 local và `.env` có `DATABASE_URL`, when gọi `GET /api/health`, then trả về HTTP `200` `{ status: "ok", database: "connected" }` dùng PostgreSQL chuẩn.
- Given user mở `/` trên Desktop hoặc Mobile, when tải xong, then hiển thị App Shell Tím–Vàng Light mode + `vi` chuẩn WCAG AA, thu gọn Sidebar trên Desktop và mở Drawer trên Mobile.
- Given user đổi `VI / EN` và `Light / Dark`, when thao tác rồi reload, then nhãn đổi tức thì không mất state cục bộ và theme giữ nguyên sau reload.
- Given chạy `npx tsc --noEmit`, `npx vitest run --reporter=verbose`, và `npm run build`, when hoàn tất, then cả 3 trả về exit code `0`.

## Implementation Notes

- Khởi tạo dự án Next.js 16.1.6 (App Router, Turbopack, TypeScript strict, Tailwind CSS v4) trực tiếp tại root workspace mà không ảnh hưởng các thư mục tài liệu/BMAD hiện hữu.
- Cấu hình PostgreSQL 16 local trong `docker-compose.yml` qua cổng `127.0.0.1:${POSTGRES_PORT:-5433}:5432` để tránh xung đột với container PostgreSQL local khác trên cổng `5432`.
- Sau Review Pass 1: vá `src/db/index.ts` cache singleton `pg.Pool` ở mọi môi trường (gọi `.end()` pool cũ khi đổi `DATABASE_URL`, gắn `pool.on('error')`, `statement_timeout: 3000`, `getPool()` trong `try/catch`); thêm `Cache-Control: no-store` cho `/api/health`; nạp `.env` trong `drizzle.config.ts`; sửa `overflow-x: clip` bảo toàn sticky topbar; tách side-effect khỏi state updater `toggleLocale`; thêm `matchesRoutePrefix` và truyền `role` vào `AppTopbar`; chuyển khu vực `StateFeedback` trên trang chủ sang preview tương tác mặc định `'empty'`; mở rộng lên 15 Vitest unit/component tests PASS.

## Spec Change Log

## Review Triage Log

### Pass 1 (2026-11-29) — Verdict counts: high=6, medium=19, low=3, false=2, maybe-false=0

| Lens | Finding | Verdict | Route | Evidence / Action |
|------|---------|---------|-------|-------------------|
| blind-hunter | `src/db/index.ts` production pool leak & missing `pool.on('error')` | high | patch | Đã xác nhận `globalForDb.__pgPool` chỉ gán khi `NODE_ENV !== 'production'` và thiếu `pool.on('error')`; vá cache mọi môi trường + gắn error listener. |
| blind-hunter | `package.json` `"lint": "next lint"` hỏng trên Next.js 16 không có ESLint | medium | patch | Đã xác nhận `next@^16.1.6` đã bỏ `next lint`; xóa script `lint` hỏng. |
| blind-hunter | `globals.css` & `app-shell.tsx` dùng `overflow-x: hidden` phá vỡ `sticky top-0` | high | patch | Đã xác nhận cả hai nơi dùng `hidden`; đổi sang `overflow-x: clip` / `overflow-x-clip`. |
| blind-hunter | `globals.css` khai báo font `Inter`/`Be Vietnam Pro` không nạp `next/font` | low | reject | Fallback `system-ui` hiển thị tốt tiếng Việt và tránh phụ thuộc mạng khi `next build`. |
| blind-hunter | `language-provider.tsx` side-effect trong state updater `toggleLocale` & flash đầu tải | medium | patch | Đã xác nhận `toggleLocale` gọi DOM/`localStorage` trong updater callback; sửa sang tính `next` ngoài updater và gọi `setLocale(next)`. SSR mặc định `vi` theo spec là hành vi đúng. |
| blind-hunter | `app-topbar.tsx` gắn cứng `shell.guestBadge` dù `AppShell` nhận `role` | medium | patch | Đã xác nhận `AppTopbar` không nhận `role`; truyền `role` từ `AppShell` và hiển thị nhãn đúng vai trò. |
| blind-hunter | Thiếu route `/courses` và khớp prefix lỏng không có ranh giới `/` | medium | patch | Các route Story 1.2–1.4 nằm ngoài phạm vi `<frozen-after-approval>`, nhưng lỗi `startsWith` thiếu ranh giới `/` trong `navigation.ts` và `app-sidebar.tsx` là thật; thêm `matchesRoutePrefix`. |
| blind-hunter | Thiếu focus trap/scroll-lock cho mobile drawer và focus giữ nút collapse | low | reject | Thêm focus-trap/scroll-lock vượt quá mức tối giản cần thiết của Story 1.1; `role="dialog"`, backdrop và `Escape` đã đáp ứng AC. |
| blind-hunter | `PortalHomePage` render `StateFeedback kind="error"` kèm `onRetry={() => {}}` vô tác dụng | medium | patch | Đã xác nhận `role="alert"` bắn ngay khi trang lành mạnh tải và nút Retry rỗng; đổi khu vực mẫu thành bộ chọn xem trước tương tác mặc định `'empty'` và `onRetry` hoạt động thật. |
| blind-hunter | `/api/health` thiếu `Cache-Control: no-store` và `statement_timeout` | medium | patch | Đã xác nhận thiếu header và timeout; thêm `Cache-Control: no-store` và `statement_timeout: 3000`. |
| blind-hunter | `drizzle.config.ts` không tự nạp `.env` khi chạy CLI | low | patch | Vá 1 dòng bằng `process.loadEnvFile?.()` có sẵn trên Node 24, không thêm dependency. |
| blind-hunter | Thiếu test `getDb()`, `NODE_ENV=production`, non-guest role, `StateFeedback`, mobile close | medium | patch | Bổ sung vào `tests/db-health.test.ts` và `tests/app-shell.test.tsx`. |
| edge-case-hunter | `src/db/index.ts:35-38` `NODE_ENV=production` tạo pool mới mỗi lần gọi | high | patch | Cùng nguyên nhân gốc với `blind-hunter` #1; vá cache singleton mọi môi trường. |
| edge-case-hunter | `src/db/index.ts:24-38` đổi `DATABASE_URL` không gọi `end()` pool cũ | medium | patch | Đã xác nhận ghi đè không đóng pool cũ; gọi `void globalForDb.__pgPool.end().catch(() => {})` trước khi tạo mới. |
| edge-case-hunter | `src/db/index.ts:28-33` thiếu `pool.on('error')` gây crash idle error | high | patch | Cùng nguyên nhân gốc với `blind-hunter` #1; gắn `pool.on('error', () => {})`. |
| edge-case-hunter | `src/db/index.ts:57-68` `getPool()` nằm ngoài `try/catch` trong `checkDatabaseConnection()` | medium | patch | Đã xác nhận nếu `new Pool` throw đồng bộ sẽ thành HTTP 500; đưa `getPool()` vào trong `try/catch`. |
| edge-case-hunter | `src/lib/navigation.ts:148-150` `getBreadcrumbKey` khớp prefix thiếu ranh giới `/` | medium | patch | Cùng nguyên nhân gốc với `blind-hunter` #7; dùng `matchesRoutePrefix`. |
| edge-case-hunter | `src/components/shell/app-sidebar.tsx:74-77` `isActive` khớp prefix thiếu ranh giới `/` | medium | patch | Cùng nguyên nhân gốc với `blind-hunter` #7; dùng `matchesRoutePrefix`. |
| edge-case-hunter | `src/components/shell/app-topbar.tsx:56-58` badge luôn hiển thị Guest | medium | patch | Cùng nguyên nhân gốc với `blind-hunter` #6; truyền `role` vào `AppTopbar`. |
| edge-case-hunter | `src/db/index.ts:35-38` (claim) vi phạm cam kết singleton `pg.Pool` ở production | high | patch | Đã xác nhận; vá cùng `src/db/index.ts`. |
| verification-gap | Chưa kiểm thử khôi phục locale `'en'` từ `localStorage` khi mount | medium | patch | Pre-verified; bổ sung test mount với `em_locale='en'` trong `tests/app-shell.test.tsx`. |
| verification-gap | `tests/db-health.test.ts` chưa kiểm tra tham số `Pool`, trim URL, tái sử dụng/đổi URL | medium | patch | Pre-verified; nâng cấp `MockPool` kiểm tra options, whitespace URL, reuse/invalidation và `getDb()`. |
| verification-gap | `StateFeedback` chỉ mount mà chưa có assertion vai trò ARIA & `onRetry` | medium | patch | Pre-verified; thêm assertions cho 3 trạng thái và callback `onRetry`. |
| verification-gap | `AppSidebar` chưa test `aria-current="page"` trên route con và đóng drawer qua nút `X`/link | medium | patch | Pre-verified; bổ sung test non-root route, boundary `/courses-faq`, nút `X` và click link mobile. |
| verification-gap | `ThemeToggle` chưa test chuyển ngược `dark -> light` | medium | patch | Pre-verified; bổ sung click lần 2 và test remount giữ trạng thái `dark`. |
| verification-gap | Other: `getPool()` rò rỉ pool ở production | high | patch | Đã xác nhận (trùng gốc với `blind-hunter` #1); vá trong `src/db/index.ts`. |
| intent-alignment | Bề mặt test DB dùng mock thay vì kiểm tra options/`getDb()` | medium | patch | Đã kiểm chứng runtime Docker Postgres 16 + HTTP 200; bổ sung unit tests cho `getDb()` & options `Pool`. |
| intent-alignment | `src/components/ui/*` viết bằng `cva`+`cn` không có `components.json`/`@radix-ui` | false | reject | Các primitive tối giản theo chuẩn `shadcn/ui` đáp ứng đầy đủ Story 1.1 mà không thêm gói thừa. |
| intent-alignment | Chưa có test remount/reload cho `'en'` và `'dark'` trong `tests/app-shell.test.tsx` | medium | patch | Bổ sung test remount xác minh bền vững `'en'` và `'dark'`. |
| intent-alignment | 8 route trong `navigation.ts` chưa có file trang trong `src/app/` | false | reject | Bị loại trừ tường minh bởi mục Never trong `<frozen-after-approval>` (thuộc Story 1.2–1.4 & Epic 3–5). |

## Design Notes

- **Tím–Vàng WCAG AA:** Light mode nền `#FAF9FC`, bề mặt `#FFFFFF`, chữ `#1E1633`, primary tím `#5B21B6` (tương phản `> 9:1` với trắng), accent vàng `#B45309` / `#D97706` (`#92400E` trên `#FEF3C7` đạt `> 7:1`). Dark mode nền `#120D1D`, bề mặt `#1C152B`, chữ `#F5F3FF`, primary `#A78BFA`, accent `#FBBF24`.
- **i18n không reload:** `LanguageProvider` + từ điển phẳng ép kiểu `MessageKey` để bắt thiếu bản dịch lúc `tsc`.

## Verification

**Commands:**
- `docker compose up -d && docker compose ps` -- expected: Postgres 16 `healthy` trên cổng `5433`.
- `npx tsc --noEmit` -- expected: exit code `0`.
- `npx vitest run --reporter=verbose` -- expected: toàn bộ tests PASS.
- `npm run build` -- expected: production build thành công.

**Manual checks (if no CLI):**
- Mở `http://localhost:3000` kiểm tra App Shell Tím–Vàng trên Desktop & Mobile, đổi `VI/EN`, đổi `Light/Dark` sau reload, và `GET /api/health` trả `200 OK`.
