# Handoff: Xử lý Code Review tính năng Danh mục Bài giảng Database (`lessons-db`)

> **Ngày tạo:** 2026-12-08  
> **Commit nền:** `c12d755` (`main`)  
> **Phạm vi:** Sửa toàn bộ các phát hiện từ Code Review (3 High, 3 Medium, 4 Low + Test Gaps) cho tính năng chuyển danh mục bài giảng từ `legacy-resources.ts` vào PostgreSQL, phân quyền lớp/học viên và Bulk Import URL.

---

## 1. Bối cảnh & Trạng thái hiện tại

- **Đã hoàn thành ở session trước:**
  - Audit 37 mục trong `src/lib/courses/legacy-resources.ts` (8 `public`, 29 khóa theo lớp; 10 mục đã nối tới route nội bộ `/writing/guides/*` và `/writing/practice/*`, 27 mục còn lại trỏ về placeholder `https://resources.example.com/`).
  - Thêm 3 bảng PostgreSQL (`lessons`, `lesson_class_access`, `lesson_user_access`) trong `src/db/schema/lms.ts` + migration `drizzle/0009_thick_nick_fury.sql` + hàm `seedLessons` trong `src/db/seed.ts`.
  - Tạo lớp domain & DB (`src/lib/lessons/validation.ts`, `src/lib/lessons/queries.ts`) và chuyển `src/lib/courses/queries.ts`, `src/app/(portal)/page.tsx`, `src/components/courses/course-hub-client.tsx`, `src/components/home/home-client.tsx` sang đọc từ DB.
  - Tạo Admin API (`/api/admin/lessons`, `/api/admin/lessons/[lessonId]`, `/api/admin/lessons/bulk-import`) và giao diện `/admin/lessons` + modal Bulk Import URL.
  - Đã pass ở session trước: `npx tsc --noEmit` (0 lỗi), `npx vitest run --reporter=verbose` (51/51 files, 307/307 tests), và 9/9 test case `/verify-ui` (bằng chứng tại `verify-evidence/lessons-db/README.md`).
- **Môi trường local:**
  - PostgreSQL container `english-materials-postgres` chạy tại `127.0.0.1:5433`.
  - Dev server `npm run dev` chạy tại `http://localhost:3500`.

> [!WARNING]
> **Lưu ý Git Working Tree (Bắt buộc đọc trước khi sửa/commit):**  
> Repo đang có sẵn các thay đổi chưa commit của những tính năng khác (`/admin/accounts`, `account-inactive`, `internal-registration`, `admin-preview`, `skin-v3-brand`, `password-reset`, `staging-basic-auth`), kể cả trên các file dùng chung (`drizzle/meta/_journal.json`, `src/lib/i18n/messages.ts`, `src/lib/navigation.ts`, `src/components/admin/admin-overview-client.tsx`, `src/app/(portal)/page.tsx`).  
> - **KHÔNG** revert, ghi đè hay chạy `git checkout` / `git restore` làm mất code sẵn có.  
> - **KHÔNG** chạy `git commit -a` gộp nhầm khi chưa được người dùng xác nhận.  
> - Thư mục `verify-evidence/lessons-db/` mặc định **không commit** theo quy định của `/verify-ui`.

---

## 2. Danh sách file thuộc phạm vi tính năng `lessons-db`

- **Database & Seed:**
  - `src/db/schema/lms.ts`
  - `drizzle/0009_thick_nick_fury.sql` & `drizzle/meta/0009_snapshot.json`
  - `src/db/seed.ts`
- **Domain, Validation & Queries:**
  - `src/lib/lessons/validation.ts`
  - `src/lib/lessons/queries.ts`
  - `src/lib/courses/queries.ts`
- **API Routes:**
  - `src/app/api/admin/lessons/route.ts`
  - `src/app/api/admin/lessons/[lessonId]/route.ts`
  - `src/app/api/admin/lessons/bulk-import/route.ts`
- **Pages & UI Components:**
  - `src/app/(portal)/page.tsx`
  - `src/app/(portal)/admin/lessons/page.tsx`
  - `src/components/admin/admin-lessons-client.tsx`
  - `src/components/admin/lesson-bulk-import-dialog.tsx`
  - `src/components/admin/admin-overview-client.tsx` (card `admin-card-lessons`)
  - `src/components/courses/course-hub-client.tsx`
  - `src/components/home/home-client.tsx`
  - `src/lib/navigation.ts` (`admin-lessons`)
  - `src/lib/i18n/messages.ts` (`nav.adminLessons`, `courses.manageLessonsLink`, `admin.lessons.*`)
- **Tests & Evidence:**
  - `tests/lessons-management.test.ts`
  - `verify-evidence/lessons-db/verify.mjs`, `verify-evidence/lessons-db/README.md`

---

## 3. Danh sách các lỗi & điểm cần sửa từ Code Review

### Mức độ Cao (High)

1. **Lệch hoa/thường `slug` giữa `seedLessons` và `normalizeLessonSlug`**
   - **File:** `src/db/seed.ts` (dòng 120–143), `src/lib/lessons/validation.ts` (dòng 78–90), `src/lib/lessons/queries.ts` (dòng 798–805).
   - **Nguyên nhân:** `seedLessons` chèn nguyên `item.legacySlug` có chữ hoa ở 20/37 bài (vd: `B1-Unit-1-sport-fitness-en`, `SDH-speaking-practice-bank`, `keynote6_Unit_All_in_a_days_work_C1`), trong khi `normalizeLessonSlug` / `deriveSlugFromUrl` luôn ép chữ thường và query `inArray(lessons.slug, batchSlugs)` trong PostgreSQL phân biệt hoa/thường. Khi Bulk Upsert hoặc khi Admin sửa bài seed cũ rồi chạy lại `npm run db:seed`, có thể tạo bản ghi trùng hoặc crash `23505` trên PK `lessons.id`.
   - **Cách sửa:**
     - Trong `src/db/seed.ts`: chuẩn hóa `slug: normalizeLessonSlug(item.legacySlug)` và dùng `.onConflictDoNothing()` (không khóa riêng `target: lessons.slug`, để an toàn cho cả xung đột `id` và `slug`).
     - Chạy câu lệnh SQL cập nhật 20 slug đã seed trong DB local về chữ thường (`UPDATE lessons SET slug = lower(slug) WHERE slug <> lower(slug);`), hoặc tạo migration/seed đồng bộ sạch sẽ.
     - Cập nhật assertion tương ứng trong `tests/lessons-management.test.ts` (vd: `sdh-speaking-practice-bank`, `b1-unit-1-sport-fitness-en`).

2. **Bắt lỗi khóa ngoại `23503` cho `allowedClassIds` / `allowedUserIds` & lọc học viên active**
   - **File:** `src/lib/lessons/queries.ts` (dòng 388–398, 544–582, 672–716, 847–945) và `src/lib/lessons/validation.ts` (`mapLessonApiErrorToMessageKey`).
   - **Nguyên nhân:**
     - Nếu `allowedClassIds` hoặc `allowedUserIds` chứa ID không tồn tại (hoặc lớp/học viên vừa bị xóa), insert vào `lesson_class_access` / `lesson_user_access` ném lỗi PostgreSQL `23503` nhưng `catch` chỉ bắt `23505` nên trả nhầm `503 DATABASE_UNAVAILABLE`.
     - `listLessonAccessOptions()` hiện chỉ lọc `eq(user.role, 'student')` mà bỏ qua `eq(user.isActive, true)`, làm hiện cả học viên đang bị khóa.
   - **Cách sửa:**
     - Trong `listLessonAccessOptions()`: đổi điều kiện thành `and(eq(user.role, 'student'), eq(user.isActive, true))`.
     - Trong `createLessonRecord`, `updateLessonRecord`, `bulkImportLessons`: bắt thêm `getPgConstraintErrorCode(error) === '23503'` (hoặc kiểm tra tồn tại các ID trước khi insert) và trả `{ ok: false, status: 400, code: 'INVALID_ACCESS_TARGET' }`; bổ sung mã lỗi này vào `LessonMutationResult`, `mapLessonApiErrorToMessageKey` và `messages.ts` (`vi` + `en`).

3. **Sai điều kiện fallback về `LEGACY_RESOURCES` khi DB rỗng**
   - **File:** `src/lib/courses/queries.ts` (dòng 156–159).
   - **Nguyên nhân:** Điều kiện `lessonsResult.status === 'ok' && lessonsResult.lessons.length > 0` khiến nếu Admin ẩn (`isActive = false`) hoặc xóa toàn bộ bài giảng trong DB, `/courses` và `/` lại tự fallback hiển thị 37 bài hardcode cũ.
   - **Cách sửa:** Đổi thành `lessonsResult.status === 'ok' ? projectLessonsForViewer(lessonsResult.lessons, scope) : projectResourcesForViewer(LEGACY_RESOURCES, scope)`. Kiểm tra kỹ các unit test cũ (`tests/courses-catalog.test.ts`) để chắc chắn không vỡ test khi `getDb()` bị mock lỗi hoặc null.

### Mức độ Trung bình (Medium)

4. **Đồng nhất điều kiện `classIsActive` giữa `teacher` và `student`**
   - **File:** `src/lib/courses/queries.ts` (dòng 114–133).
   - **Nguyên nhân:** `teacher` lọc `item.isActive`, trong khi `student` chỉ lọc `item.status === 'active'` mà không kiểm tra `item.classIsActive`.
   - **Cách sửa:** Kiểm tra chính sách của app (nếu lớp đóng không còn mở học liệu thì thêm `&& item.classIsActive` cho `student`; nếu học viên vẫn xem được bài của lớp cũ thì bỏ lọc `isActive` ở `teacher` để đồng nhất 2 vai trò). Cập nhật `tests/courses-pages.test.tsx` / `tests/lessons-management.test.ts` tương ứng.

5. **Bulk Import: tách nhầm URL chứa dấu phẩy, reset `allowedCourseSlugs`, và `sortOrder` nối tiếp**
   - **File:** `src/lib/lessons/validation.ts` (dòng 318–329), `src/lib/lessons/queries.ts` (dòng 825–845, 890).
   - **Cách sửa:**
     - Trong `splitBulkColumns`: nếu không có `\t` hay `|` và bản thân cả dòng `isSafeLessonUrl(line.trim()) === true`, trả ngay `[line.trim()]` trước khi rẽ vào `splitCsvFields(line)` (tránh cắt nhầm URL chứa `,`).
     - Trong `bulkImportLessons` (`upsert`): nếu `row.accessScope !== 'course'`, set thêm `allowedCourseSlugs: []` khi update.
     - Tính `maxSortOrder` hiện tại trong bảng `lessons` (trong transaction) và gán `sortOrder: maxSortOrder + 1 + index` khi tạo mới thay vì hardcode `100 + index`.

6. **Hiển thị đúng chi tiết `issues[0].message` khi API trả `400 VALIDATION_ERROR`**
   - **File:** `src/components/admin/admin-lessons-client.tsx` (dòng 404–413), `src/components/admin/lesson-bulk-import-dialog.tsx` (dòng 208–216).
   - **Cách sửa:** Đọc thêm `issues?: Array<{ path?: string; message?: string }>` từ response JSON; nếu `payload?.error === 'VALIDATION_ERROR'` và có `payload.issues?.[0]?.message`, truyền mã lỗi đó vào `mapLessonApiErrorToMessageKey` để hiển thị thông báo chính xác thay vì lỗi chung.

### Mức độ Nhỏ & Chất lượng Code (Low / Polish)

7. **Xử lý cảnh báo ESLint `react-hooks/set-state-in-effect`**
   - **File:** `src/components/admin/admin-lessons-client.tsx` (dòng 77–80).
   - **Cách sửa:** Loại bỏ `useEffect(() => { setLessonList(initialLessons); }, [initialLessons]);` (cập nhật state trực tiếp qua `refreshLessonsFromApi` / mutation handlers; hoặc đồng bộ theo pattern không kích hoạt `set-state-in-effect`) để `npx eslint` đạt 0 warnings.

8. **Reset file input khi chọn lại cùng file trong Bulk Import**
   - **File:** `src/components/admin/lesson-bulk-import-dialog.tsx` (dòng 447–455).
   - **Cách sửa:** Thêm `onClick={(event) => { event.currentTarget.value = ''; }}` vào `<input type="file">`.

9. **Hiển thị danh sách học viên được cấp quyền & sửa `aria-label` cho link nội bộ**
   - **File:** `src/components/admin/admin-lessons-client.tsx` (dòng 1241–1246), `src/components/courses/course-hub-client.tsx` (dòng 552), `src/components/home/home-client.tsx` (dòng 721).
   - **Cách sửa:**
     - Tạo `studentById` map ở `AdminLessonsClient` để hiển thị tên/username cạnh số lượng học viên được cấp quyền (tương tự mã lớp).
     - Với link nội bộ (`resource.externalUrl.startsWith('/')`), `aria-label` chỉ dùng `${resource.title} — ${t('courses.openNewTab')}` (không nói "mở trong tab mới").

10. **Sắp xếp lại `lessonList` sau khi tạo/sửa trên UI**
    - **File:** `src/components/admin/admin-lessons-client.tsx` (dòng 417–422).
    - **Cách sửa:** Tạo helper `sortLessonRecords(list, courseById)` sắp xếp theo `(course.sortOrder, lesson.sortOrder, lesson.createdAt)` và áp dụng khi thêm/cập nhật bài giảng.

### Khoảng trống kiểm thử (Test Gaps cần bổ sung vào `tests/lessons-management.test.ts`)
- Test `parseBulkLessonInput` với bare URL chứa dấu phẩy `,` (vd: `https://res.cloudinary.com/demo/image/upload/w_800,q_auto/lesson-1`).
- Test `createLessonRecord`, `updateLessonRecord`, `bulkImportLessons` trực tiếp với mock DB (kiểm tra lỗi `23503`, `23505`, `upsert` đổi `accessScope` xóa grants cũ, `sortOrder` nối tiếp).
- Test `getCourseHubData` khi DB trả `status: 'ok'` với `lessons: []` không fallback về `LEGACY_RESOURCES`, và chỉ fallback khi `status: 'error'`.

---

## 4. Lệnh kiểm chứng bắt buộc sau khi sửa

```bash
# 1. Đồng bộ lại slug DB local về chữ thường và test lại seed idempotent
docker exec english-materials-postgres psql -U postgres -d english_materials -c "UPDATE lessons SET slug = lower(slug) WHERE slug <> lower(slug);"
npm run db:seed

# 2. Kiểm tra TypeScript, ESLint và toàn bộ Vitest suite
npx tsc --noEmit
npx eslint src/lib/lessons/ src/app/api/admin/lessons/ src/app/\(portal\)/admin/lessons/ src/components/admin/admin-lessons-client.tsx src/components/admin/lesson-bulk-import-dialog.tsx src/components/courses/course-hub-client.tsx src/components/home/home-client.tsx src/lib/courses/queries.ts src/db/seed.ts tests/lessons-management.test.ts
npx vitest run --reporter=verbose

# 3. Chạy lại /verify-ui (đảm bảo dev server port 3500 đang chạy)
node verify-evidence/lessons-db/verify.mjs
```

---

## 5. Prompt mẫu để dán vào session mới

```text
Hãy đọc file docs/handoff-lessons-db-review-fixes.md và thực hiện sửa toàn bộ các mục trong phần 3 (High, Medium, Low và Test Gaps).
Lưu ý: không revert hoặc gộp nhầm các thay đổi chưa commit của tính năng khác trong git working tree.
Sau khi sửa xong, chạy đầy đủ các lệnh kiểm chứng ở phần 4 (db:seed, tsc --noEmit, eslint không còn warning, npx vitest run --reporter=verbose, và node verify-evidence/lessons-db/verify.mjs), cập nhật verify-evidence/lessons-db/README.md và báo cáo lại chi tiết.
```
