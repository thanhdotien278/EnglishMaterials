# Hướng dẫn Deploy Production theo PA1 (Vercel + Neon + Resend + P.A. Việt Nam)

Tài liệu này hướng dẫn từng bước đưa **EnglishMaterials** lên domain `levienlanhuong.com` theo kiến trúc:
- **Web App:** Vercel (Next.js 16)
- **PostgreSQL:** Neon (Region Singapore `aws-ap-southeast-1`)
- **Email đặt lại mật khẩu:** Resend
- **Tên miền & Email doanh nghiệp:** P.A. Việt Nam (giữ nguyên dịch vụ email đang dùng)

---

## 1. Tạo cơ sở dữ liệu trên Neon

1. Đăng nhập [Neon](https://neon.tech) và tạo project mới:
   - **PostgreSQL version:** `16`
   - **Region:** `AWS Asia Pacific (Singapore) — ap-southeast-1`
2. Trong mục **Connection Details**, lấy 2 chuỗi kết nối (đều có `?sslmode=require`):
   - **Pooled connection string** (host có `-pooler.`, dùng cho **Vercel** `DATABASE_URL`).
   - **Direct connection string** (host không có `-pooler.`, dùng tạm từ máy local để chạy migration/seed/bootstrap).

---

## 2. Khởi tạo Schema, Dữ liệu chuẩn và Tài khoản Admin đầu tiên

Chạy từ thư mục gốc repo trên máy local (thay `<NEON_DIRECT_URL>` bằng Direct connection string ở Bước 1):

```bash
# 1) Chạy toàn bộ Drizzle migrations (0000 -> 0010)
DATABASE_URL="<NEON_DIRECT_URL>" npm run db:migrate

# 2) Seed 6 khóa học, 5 rubric (gồm rubric 5 tiêu chí mới), bài giảng & bài luyện viết
DATABASE_URL="<NEON_DIRECT_URL>" npm run db:seed

# 3) Tạo tài khoản Admin đầu tiên (từ chối ghi đè nếu email đã tồn tại; mật khẩu >= 12 ký tự)
DATABASE_URL="<NEON_DIRECT_URL>" \
ADMIN_EMAIL="admin@levienlanhuong.com" \
ADMIN_USERNAME="admin" \
ADMIN_NAME="Admin" \
ADMIN_PASSWORD="Doi-Mat-Khau-Manh-12-Ky-Tu!" \
npm run admin:bootstrap
```

> **Lưu ý:** Không chạy `--with-demo` hay `SEED_DEMO_USERS=true` trên DB production.

---

## 3. Cấu hình gửi Email đặt lại mật khẩu trên Resend

1. Đăng nhập [Resend](https://resend.com) → **Domains** → **Add Domain**.
2. Nên dùng subdomain riêng cho email hệ thống, ví dụ `mail.levienlanhuong.com` (tránh xung đột SPF/DKIM với hộp thư hiện tại trên P.A. Việt Nam).
3. Thêm các bản ghi DNS (`TXT` / `MX` / `CNAME` cho SPF & DKIM) theo hướng dẫn của Resend vào trang quản lý DNS của P.A. Việt Nam.
   - **Tuyệt đối không xóa hoặc sửa bản ghi `MX` gốc** của `levienlanhuong.com` đang trỏ về mail server của P.A. Việt Nam.
4. Sau khi trạng thái chuyển **Verified**, tạo API Key (`RESEND_API_KEY`) và đặt `PASSWORD_RESET_FROM_EMAIL="EnglishMaterials <noreply@mail.levienlanhuong.com>"`.

---

## 4. Import Repo lên Vercel & Thiết lập Environment Variables

1. Push mã nguồn nhánh `main` lên GitHub (`git push origin main`).
2. Vào [Vercel](https://vercel.com) → **Add New Project** → chọn repo `EnglishMaterials`.
3. Tại mục **Environment Variables** (chọn phạm vi `Production`), khai báo đầy đủ các biến sau:

| Biến môi trường | Bắt buộc | Giá trị khuyến nghị cho Production |
|---|---|---|
| `DATABASE_URL` | **Có** | Neon **Pooled** connection string (`...-pooler...sslmode=require`) |
| `BETTER_AUTH_SECRET` | **Có** | Chuỗi ngẫu nhiên >= 32 ký tự (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | **Có** | `https://levienlanhuong.com` |
| `SETTINGS_ENCRYPTION_KEY` | **Rất nên có** | Chuỗi ngẫu nhiên >= 32 ký tự riêng biệt (`openssl rand -base64 32`) |
| `ALLOW_PUBLIC_REGISTRATION` | Nên đặt rõ | `false` *(mặc định tự khóa ở `production`, chỉ đặt `true` khi muốn mở tự đăng ký)* |
| `RESEND_API_KEY` | **Có** (nếu dùng quên mật khẩu) | API key từ Resend |
| `PASSWORD_RESET_FROM_EMAIL` | **Có** (nếu dùng quên mật khẩu) | `EnglishMaterials <noreply@mail.levienlanhuong.com>` |
| `AI_PROVIDER` | Tùy chọn | `gemini` / `openai` / `anthropic` *(có thể đổi nóng trong `/admin/settings`)* |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | Tùy chọn | Có thể đặt ở Env hoặc nhập trực tiếp trong `/admin/settings` (được mã hóa AES-256-GCM) |
| `NEXT_PUBLIC_LEGACY_BASE_URL` | Tùy chọn | URL gốc tài nguyên legacy (ví dụ `https://levienlanhuongk84.github.io` hoặc subdomain hosting P.A.) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Tùy chọn | Nếu dùng đăng nhập Google; thêm callback `https://levienlanhuong.com/api/auth/callback/google` trong Google Cloud Console |

4. Nhấn **Deploy**.

---

## 5. Trỏ Domain `levienlanhuong.com` tại P.A. Việt Nam về Vercel

1. Trong Vercel Project → **Settings** → **Domains** → thêm `levienlanhuong.com` và `www.levienlanhuong.com`.
2. Vercel sẽ hiển thị giá trị DNS cần cấu hình. Tại trang quản lý DNS của **P.A. Việt Nam**:
   - Bản ghi `@` (`A`): trỏ về IP do Vercel cung cấp (thường `76.76.21.21` hoặc IP mới nhất hiển thị trên màn hình Vercel).
   - Bản ghi `www` (`CNAME`): trỏ về `cname.vercel-dns.com` (hoặc giá trị Vercel hiển thị).
   - **Giữ nguyên** toàn bộ bản ghi `MX` và email hiện có của P.A. Việt Nam.
3. Chờ DNS cập nhật (thường 5–30 phút) để Vercel tự cấp chứng chỉ SSL HTTPS.

---

## 6. Checklist Kiểm thử Sau khi Public

Thực hiện kiểm tra lần lượt trên `https://levienlanhuong.com`:

- [ ] `GET https://levienlanhuong.com/api/health` trả về HTTP `200` với `{"status":"ok","database":"connected"}`.
- [ ] Logo, ảnh nền giao diện và font chữ hiển thị bình thường (không có lỗi 404 trong DevTools Network).
- [ ] Truy cập `/register` hiển thị thông báo đóng đăng ký nội bộ (`ALLOW_PUBLIC_REGISTRATION=false`).
- [ ] Đăng nhập thành công bằng tài khoản Admin đã bootstrap; đổi mật khẩu mạnh hoặc kiểm tra `/profile`.
- [ ] Vào `/admin/settings`, kiểm tra lưu cấu hình AI và bấm **Test kết nối AI** thành công.
- [ ] Thử tính năng **Quên mật khẩu** (`/forgot-password`) với 1 tài khoản thử và xác nhận nhận được email từ Resend.
- [ ] Kiểm tra `https://levienlanhuong.com/robots.txt` chặn đúng các đường dẫn `/admin/`, `/teacher/`, `/api/`, `/my-results/`, `/writing/practice/`, `/courses/open/`.
- [ ] Kiểm tra Response Headers có `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.
