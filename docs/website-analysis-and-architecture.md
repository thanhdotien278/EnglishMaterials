# Phân tích Hiện trạng & Đề xuất Kiến trúc Web-App: EnglishMaterials

> [!NOTE]
> Báo cáo này được tổng hợp từ việc khảo sát thực tế toàn bộ cổng tài nguyên tĩnh cũ (GitHub Pages) (9 tab điều hướng, 83 thẻ tài nguyên, 98 đường dẫn — bao gồm các phân mục bảo vệ bằng mật khẩu).

---

## 1. Chủ ý & Mục đích cốt lõi của Hệ thống

Nhìn bề ngoài, cổng tài nguyên tĩnh cũ giống một trang tổng hợp liên kết tài liệu tiếng Anh. Tuy nhiên, khi đi sâu vào từng phân mục và luồng tương tác, **bản chất thực sự của trang web đã vượt xa một kho tài liệu tĩnh**: đây là một **Hệ thống Học tập, Khảo thí & Chấm chữa Writing bằng AI (Mini-LMS + Assessment & AI Writing Studio)** phục vụ giảng dạy tiếng Anh chuyên sâu tại một cơ sở giáo dục đại học ở Việt Nam.

### Đối tượng & Chương trình đào tạo phục vụ
1. **Sau đại học — CK1 (Chuyên khoa I):** Trình độ B1 (`Objective PET`, định hướng VSTEP B1), gồm Handbook, các bài giảng Unit tương tác, bài kiểm tra bài cũ và đề thi thử 4 kỹ năng.
2. **Sau đại học — CH / CK2 (Cao học / Chuyên khoa II):** Trình độ B2 (`Objective First`, định hướng VSTEP B2), cấu trúc tương tự CK1 nhưng mức độ học thuật cao hơn.
3. **Đại học dài hạn & Dược (K84 / DH / DUOC):** Giáo trình *Life Pre-Intermediate* (HP1–HP4), gồm bài giảng 11 bước, hoạt động nhóm trên lớp (*In-Action / Jigsaw*), bài ôn tập, kiểm tra và đề thi nói 4 học phần.
4. **Luyện thi nâng cao (IELTS):** Bài giảng C1–C2 (*Keynote 6*) và Kho tài liệu IELTS đồ sộ (1.465 file / 388 thư mục Google Drive).
5. **Giảng viên (Teachers):** Giáo án song ngữ/tiếng Việt, giáo án dự giờ (DITC), bộ Rubric chấm chữa Writing kèm prompt AI, và các cổng quản lý bài nộp/chấm điểm.

### Phát hiện kiến trúc quan trọng nhất
Hệ thống hiện tại **đã có sẵn một backend động dùng chung trên Supabase** (thông qua các RPC như `rt_api`, `aws_api`, `pt_api`, `awe_api`, `wp_api`) để:
- Lưu bài làm, tính điểm và xuất báo cáo lớp cho các bài Review Test & Mock Test.
- Tiếp nhận bài viết của học viên, gọi AI tiền chấm chữa (feedback tức thì theo rubric) và hỗ trợ giảng viên chấm duyệt (human-in-the-loop).

**Nói cách khác:** Phần "não" dữ liệu đã bắt đầu tập trung, nhưng phần "thân" (giao diện, phân quyền, quản trị nội dung và trả kết quả) đang bị **phân mảnh thành hơn 80 trang/repo tĩnh rời rạc trên GitHub Pages**.

---

## 2. Phân rã Hiện trạng & Các Điểm nghẽn Cốt lõi

Thay vì nhìn theo 83 thẻ rời rạc, toàn bộ trang web thực chất chỉ xoay quanh **7 nhóm module chức năng lặp lại**:

| # | Nhóm chức năng thực tế | Số lượng hiện tại | Cơ chế hiện hành |
|---|---|---|---|
| 1 | **Handbook & Lộ trình khóa học** | 2 (CK1, CH) | SPA 6 sheet tĩnh, checklist lưu `localStorage`, máy tính điểm |
| 2 | **Bài giảng tương tác (Lesson 11-sheet & In-Action)** | 24 bài EN + ~15 bản VN + Jigsaw | Mỗi bài là 1 repo/thư mục tĩnh riêng, nhúng audio/video MP4 trực tiếp |
| 3 | **Kiểm tra bài cũ & Thi thử 4 kỹ năng (VSTEP)** | 15 đề (CK1, CH, Life) | Shell 3 tab (`Test`, `Class report`, `Teacher`) nối Supabase `rt_api` |
| 4 | **Hướng dẫn & Luyện Viết có AI chấm** | 5 hướng dẫn + 5 app bấm giờ | Tách làm nhiều app & nhiều RPC (`aws_api`, `pt_api`, `awe_api`, `wp_api`) |
| 5 | **Ngân hàng Speaking & Thi Nói** | 2 bộ (SDH & HP1–HP4) | Trang tĩnh nhiều sheet, khóa mật khẩu riêng theo từng lớp/học phần |
| 6 | **Cổng trả kết quả chấm bài (Marking Results)** | 8 trang riêng theo ngày/lớp | Mỗi đợt chấm phải tạo 1 web tĩnh mới, học viên đăng nhập bằng mã (vd `HV07`) |
| 7 | **Kho tài nguyên & Bộ công cụ Giảng viên** | 4 mục (IELTS Drive, DITC, 2 Rubrics) | Danh mục tĩnh + liên kết Google Drive + công cụ tính điểm |

### 6 Điểm nghẽn lớn cần giải quyết khi làm lại
1. **Đứt gãy trải nghiệm (UX Fragmentation):** Có ít nhất 4 bộ giao diện/theme khác nhau (tím-vàng tối, sáng hoàn toàn cho đề thi, tím có nút đổi theme cho Writing, gọn cho In-Action); nhiều trang con không có nút quay về trang chủ; nhãn tiếng Anh và tiếng Việt trộn lẫn không nhất quán.
2. **Phân quyền & Bảo mật chắp vá:** Mật khẩu tĩnh phía trình duyệt (mật khẩu dùng chung và mật khẩu riêng từng lớp/học phần) vừa không bảo mật thực sự (nội dung vẫn nằm trên client), vừa gây phiền khi học viên phải nhập mật khẩu lặp lại nhiều lần. Trong khi đó, giảng viên phải đăng nhập lại ở từng trang con (`Teacher` tab hoặc `giao-vien.html`).
3. **Chi phí tạo & bảo trì nội dung quá cao (Content Ops):** Muốn thêm 1 bài học, 1 đề thi, hay 1 đợt trả điểm mới đều phải nhân bản mã nguồn HTML/JS/CSS, sửa tay danh sách mã lớp (`CK1-51-2810`, `CH35-2210`), rồi cập nhật thủ công vào trang chủ.
4. **Hồ sơ học viên bị xé nhỏ:** Tiến độ học nằm ở `localStorage` máy cá nhân (đổi máy là mất), điểm trắc nghiệm ở `rt_api`, bài viết ở 4 RPC khác nhau, kết quả chấm lại nằm chết trong 8 trang tĩnh → **không thể xem toàn cảnh tiến bộ của 1 học viên theo thời gian**.
5. **Không tái sử dụng UI Engine:** Nếu muốn sửa một lỗi giao diện hoặc cải tiến tính năng cho mẫu bài 11-sheet hay đề thi, hiện phải đi sửa lặp lại trên hàng chục trang độc lập.
6. **Tải nặng Media trên GitHub Pages:** File video `.mp4` và audio đặt trực tiếp trong repo gây phình dung lượng git và tải chậm trên mạng yếu.

---

## 3. Tổng hợp Workflows Cốt lõi (Core Workflows)

Một web-app chuyên nghiệp cần xoay quanh **3 vai trò** (`Học viên`, `Giảng viên`, `Quản trị/Soạn nội dung`) và **4 luồng nghiệp vụ khép kín**:

### 3.1. Luồng Học tập & Ôn luyện (Learn & Self-Study)
```mermaid
flowchart LR
    A["Đăng nhập 1 lần (SSO / Mã học viên + Lớp)"] --> B["Dashboard Khóa học của tôi (CK1 / CH / K84 / IELTS)"]
    B --> C["Handbook & Checklist (Đồng bộ Cloud)"]
    B --> D["Bài giảng 11-Sheet (Bật/Tắt EN-VN, Audio/Video)"]
    D --> E["Luyện tập tương tác & Ghi âm Speaking"]
    E --> F["Nhắc ôn Spaced Retrieval (1-3-7 ngày)"]
    F --> G["Cập nhật Hồ sơ tiến độ Học viên"]
```

### 3.2. Luồng Kiểm tra & Thi thử 4 kỹ năng (Assessment & Mock Exam)
```mermaid
flowchart LR
    T["Giảng viên mở đề cho Lớp (Thiết lập thời gian & chế độ)"] --> S1["Học viên vào làm bài (Tự nhận diện Họ tên & Lớp)"]
    S1 --> S2["Làm bài bấm giờ (Tự lưu nháp chống mất bài)"]
    S2 --> S3["Nộp bài / Hết giờ tự nộp"]
    S3 --> A1["Chấm tự động Reading & Listening"]
    S3 --> A2["Lưu bài Writing & Audio Speaking"]
    A1 --> R["Báo cáo Lớp, Xếp hạng lần 1 & Lỗi sai phổ biến"]
    A2 --> R
```

### 3.3. Luồng Luyện Viết & Chấm chữa AI + Giảng viên (Writing & Human-in-the-Loop)
```mermaid
flowchart LR
    W1["Học viên chọn dạng bài (Sentence / Paragraph / VSTEP T1 / Essay)"] --> W2["Viết theo khung từng bước (Bấm giờ + Gợi ý màu mệnh đề)"]
    W2 --> W3["Nộp bài lên hệ thống"]
    W3 --> AI["AI tiền chấm qua Server API (Rubric 4-5 tiêu chí + Highlight lỗi)"]
    AI --> GV["Teacher Grading Queue (Giảng viên duyệt, chỉnh điểm & nhận xét)"]
    GV --> PUB["Công bố điểm 1 chạm"]
    PUB --> RES["Học viên xem ngay trong mục Kết quả của tôi (Bỏ trang tĩnh rời rạc)"]
```

### 3.4. Luồng Dạy trên lớp & Vận hành Nội dung (Classroom & Content Ops)
```mermaid
flowchart LR
    C1["Giảng viên soạn/nhập dữ liệu chuẩn (JSON / Markdown / Form)"] --> C2["Lưu vào Content Store + Media trên R2/CDN"]
    C2 --> C3["Tự động hiển thị trên đúng Khóa & Lớp"]
    C3 --> CL["Chế độ Trình chiếu Lớp học (Timer, Jigsaw chia vai, Bản VN/Giáo án)"]
```

---

## 4. Cấu trúc Hệ thống Đề xuất (Unified Information Architecture)

Thay vì ~80 trang độc lập, toàn bộ hệ thống nên được hợp nhất thành **1 Web-App duy nhất** với **1 khung giao diện thống nhất (Unified App Shell)** và **6 Engine dùng chung (Data-Driven)**:

```mermaid
flowchart TD
    SHELL["Unified App Shell (Auth & Phân quyền Lớp · Điều hướng cố định · EN/VN · Light/Dark)"]

    SHELL --> M1["1. Course Hub & Handbook Engine"]
    SHELL --> M2["2. Interactive Lesson Engine (11-Sheet + In-Action Jigsaw)"]
    SHELL --> M3["3. Assessment & VSTEP Mock Engine (MCQ + 4 Skills)"]
    SHELL --> M4["4. Writing Studio & AI Marking Engine"]
    SHELL --> M5["5. Speaking Bank & Resource Library"]
    SHELL --> M6["6. Unified Results & Teacher Dashboard"]

    M1 & M2 & M3 & M4 & M5 & M6 --> API["Backend Layer (Supabase Postgres + RLS + Auth + Server AI Proxy)"]
    M2 & M3 & M5 --> CDN["Object Storage & CDN (Cloudflare R2 cho Video MP4, Audio, PDF)"]
```

### Thiết kế URL & Phân vùng rõ ràng (Route Map)
- `/` — **Trang chủ thông minh:** Tự hiển thị khóa học của người đang đăng nhập (hoặc trang giới thiệu các khóa học cho khách).
- `/courses/[courseSlug]` — **Không gian khóa học** (`ck1`, `ch`, `life-pre`, `ielts`):
  - `/handbook` — Tổng quan, lộ trình, checklist đồng bộ tài khoản, máy tính điểm.
  - `/units/[unitSlug]` — Bài giảng 11-sheet (chỉ 1 component duy nhất render mọi Unit; giảng viên có thêm nút chuyển nhanh sang chế độ *Giáo án / Bản tiếng Việt / Classroom Jigsaw*).
  - `/tests/[testSlug]` — Review Test & VSTEP Mock Test.
  - `/speaking` — Ngân hàng Speaking tự động mở khóa đúng theo lớp của học viên (không cần nhớ mật khẩu từng sheet).
- `/writing` — **Writing Studio hợp nhất:**
  - `/guides/[slug]` — Toàn bộ lý thuyết (VSTEP Writing, Academic Handbook, Sentences, 9 Paragraph Types, Essays).
  - `/practice/[mode]` — 5 chế độ luyện viết bấm giờ (Task 1, Sentence Upgrade, Paragraph, Essay, Life HP1–HP4).
  - `/ai-check` — Công cụ AI chấm chữa tức thì.
- `/library` — **Kho tài liệu (IELTS & Học liệu mở):** Tìm kiếm nhanh toàn kho, lọc theo kỹ năng.
- `/my-results` — **Hồ sơ & Kết quả của tôi:** Tập hợp toàn bộ điểm bài kiểm tra, bài luyện viết, nhận xét chấm chữa và lỗi sai của học viên trên một bảng điều khiển duy nhất (**thay thế hoàn toàn 8 trang Marking Results tĩnh**).
- `/teacher` — **Cổng Giảng viên tập trung (Role-gated):**
  - Quản lý Lớp & Học viên (tạo mã lớp `CK1-51`, `CH-35`, `DH58A`, cấp mã truy cập).
  - Bảng điểm & Báo cáo lớp (gộp toàn bộ `Class report` & `Common mistakes`).
  - Hàng đợi chấm bài Writing + AI Assist (gộp toàn bộ `giao-vien.html` và tab `Teacher`).
  - Kho Giáo án, Rubric & Công cụ xuất bản nội dung mới.

---

## 5. So sánh 3 Phương án Kiến trúc & Đề xuất Tối ưu

| Tiêu chí | Phương án A: SPA Hợp nhất (Vite + React + TS + Supabase + Cloudflare R2) | Phương án B: Full-Stack Web App (Next.js App Router + TS + Supabase + Cloudflare R2) | Phương án C: Hệ thống LMS/CMS có sẵn (Moodle / Canvas / Payload CMS + Frontend riêng) |
|---|---|---|---|
| **Mức độ phù hợp với tính năng đặc thù** | Rất cao — tùy biến tự do 100% các bài 11-sheet, Jigsaw, tô màu mệnh đề, chấm AI | **Cao nhất** — tùy biến tự do 100%, vừa có trải nghiệm app mượt vừa có lớp server an toàn | Thấp–Trung bình — các bài 11-sheet, Writing step-by-step và Jigsaw rất khó ép vào khuôn LMS truyền thống |
| **Bảo mật mật khẩu & AI API Key** | Trung bình–Cao (phải đưa logic gọi AI & kiểm tra quyền vào Supabase Edge Functions + RLS) | **Rất cao** — bảo vệ route bằng Middleware, giữ kín API Key AI trên server, chặn lộ nội dung học liệu chưa mở khóa ngay từ server | Cao, nhưng cấu hình phân quyền phức tạp |
| **Tận dụng hạ tầng Supabase sẵn có** | Tận dụng 100% | **Tận dụng 100%** (kết hợp tốt với Supabase Auth & RLS) | Phải đồng bộ hoặc di chuyển dữ liệu sang DB khác |
| **Hiệu năng & SEO (Handbook, Kho IELTS)** | Tốt cho app nội bộ; SEO yếu hơn (CSR) | **Tốt nhất** (SSR/SSG cho trang tài liệu mở, CSR cho phòng thi/luyện viết) | Trung bình (nặng tài nguyên server) |
| **Chi phí vận hành hàng tháng** | Rất thấp (\$0–\$20/tháng trên Cloudflare Pages + Supabase + R2) | Rất thấp (**\$0–\$25/tháng** trên Vercel / Cloudflare Workers + Supabase + R2) | Cao hơn (\$20–\$80+/tháng để nuôi VPS/DB riêng) |
| **Độ phức tạp triển khai & bảo trì** | **Đơn giản nhất**, không cần quản lý server, build nhanh, ít lớp trung gian | Trung bình — cấu trúc rõ ràng, chuẩn công nghiệp, rất dễ mở rộng đội ngũ/tính năng sau này | Cao — phải vận hành 2 hệ thống song song |

### Đề xuất tối ưu nhất

- **Khuyến nghị số 1 (Cân bằng tốt nhất giữa Chuyên nghiệp & Mở rộng dài hạn): Phương án B — `Next.js (App Router) + TypeScript + Tailwind CSS (shadcn/ui) + Supabase + Cloudflare R2`**
  - **Vì sao phù hợp nhất:**
    1. **Giải quyết triệt để bài toán phân quyền học liệu:** Nội dung bị khóa (CK1, Keynote C1, Speaking Bank, Giáo án) được kiểm tra quyền **ở phía Server** thay vì giấu bằng mật khẩu JS phía trình duyệt.
    2. **An toàn cho AI Marking:** Mọi lời gọi AI chấm Writing đi qua Server Route có kiểm soát quota/rate-limit theo từng lớp/học viên.
    3. **Một codebase — nhiều Engine:** Chỉ cần xây 1 *Lesson Engine*, 1 *Test Engine*, 1 *Writing Engine* và 1 *Teacher Dashboard*, dữ liệu bài học tách riêng thành JSON/MDX hoặc bảng Supabase. Từ đó thêm bài mới mất vài phút thay vì tạo web mới.
    4. **Kế thừa mượt Supabase hiện tại:** Không phải vứt bỏ dữ liệu bài thi/bài viết cũ; có thể bọc lại các RPC cũ trong lúc chuẩn hóa dần schema DB.
    5. **Sẵn sàng mở rộng tương lai:** Dễ dàng nâng cấp thành nền tảng đa giảng viên, theo dõi phân tích học tập (Learning Analytics), gửi thông báo lịch ôn, hoặc thu phí khóa học nếu cần.

- **Lựa chọn thay thế tối giản (nếu ưu tiên tốc độ triển khai & giữ kiến trúc thuần static/edge giống hiện tại): Phương án A — `Vite + React + TypeScript + Supabase (Auth + RLS + Edge Functions) + Cloudflare R2`**.
  - Rất gọn nhẹ, gần gũi với cách làm SPA hiện tại, vẫn đạt 90% sức mạnh của Phương án B miễn là mọi kiểm tra quyền nội dung và gọi AI được xử lý qua Supabase RLS & Edge Functions.

---

## 6. Lộ trình Chuyển đổi theo Giai đoạn (Không gián đoạn lớp đang học)

Thay vì xây lại toàn bộ 83 mục cùng lúc (rủi ro cao, lâu ra sản phẩm), nên áp dụng chiến lược **chuyển đổi cuốn chiếu (Strangler Fig)** trong 4 giai đoạn:

1. **Giai đoạn 1 — Khung Nền tảng, Phân quyền & Cổng Kết quả/Giảng viên (MVP Core):**
   - Xây dựng App Shell thống nhất (điều hướng, giao diện đồng bộ, EN/VN, Light/Dark).
   - Thiết lập đăng nhập linh hoạt (**Mã lớp / Mã học viên** cho trải nghiệm nhanh như cũ + **Tài khoản Email/Password** cho Giảng viên & Admin, bảo vệ bằng Supabase Auth + RLS).
   - Xây **Unified Results Portal** (`/my-results`) và **Teacher Grading Dashboard** (`/teacher`) kết nối trực tiếp dữ liệu Supabase hiện có → **chấm dứt ngay việc tạo trang kết quả tĩnh rời rạc**.
2. **Giai đoạn 2 — Hợp nhất Engine Kiểm tra & Luyện Viết (High-Value Dynamic Apps):**
   - Xây 1 **Assessment Engine** duy nhất thay thế 15 trang Review Test & VSTEP Mock Test.
   - Xây 1 **Writing Studio Engine** duy nhất thay thế 5 app luyện viết bấm giờ + 3 hướng dẫn viết có nộp bài + AI Marking chuẩn hóa.
   - Chuẩn hóa dần 5 RPC (`rt_api`, `aws_api`, `pt_api`, `awe_api`, `wp_api`) về một mô hình bảng thống nhất (`courses`, `classes`, `students`, `assignments`, `submissions`, `grades`).
3. **Giai đoạn 3 — Chuẩn hóa Engine Bài giảng 11-Sheet & Hạ tầng Media:**
   - Xây 1 **Lesson Engine** duy nhất đọc nội dung bài học từ định dạng dữ liệu chuẩn (JSON/MDX), tích hợp sẵn chuyển đổi EN/VN, chế độ Giáo viên/Lớp học (Timer, Jigsaw) và lưu tiến độ lên cloud.
   - Di chuyển toàn bộ video `.mp4` và audio nặng sang **Cloudflare R2** (miễn phí băng thông egress, tải nhanh).
   - Chuyển đổi từng khóa học theo thứ tự ưu tiên (ví dụ: CK1 → CH → Life Pre-Int → IELTS).
4. **Giai đoạn 4 — Tối ưu Vận hành Nội dung & Mở rộng:**
   - Tích hợp **Speaking Bank** (mở khóa tự động theo lớp) & **Kho tài liệu IELTS** có tìm kiếm nâng cao.
   - Thêm công cụ **Content Builder / Import** cho giảng viên (tạo đề thi, nhập bài viết/bài giảng mới trực tiếp trên web hoặc từ file Markdown/JSON mà không cần đụng code).
   - Xây **Learning Analytics** (biểu đồ tiến bộ từng học viên theo kỹ năng & nhóm lỗi hay gặp).
