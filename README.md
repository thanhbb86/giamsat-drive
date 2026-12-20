# DriveGuard — Hệ thống Giám sát Google Drive Trực tuyến & Cảnh báo khẩn (GitHub + Supabase)

Ứng dụng giám sát thay đổi Google Drive 24/7 **100% miễn phí (không cần thẻ tín dụng)**, vận hành trên **GitHub (Pages + Actions 24/7)** kết hợp **Supabase (Auth, PostgreSQL, Realtime, RLS)**, cài đặt được trên **Windows (`DriveGuard.exe` hoặc PWA)** và **điện thoại Android (PWA + Web Push VAPID)**.

## Tính năng chính

1. **Dashboard Giám sát Trực tuyến (Supabase Realtime):**
   - Thống kê KPI tổng quan, biểu đồ biến động 7 ngày gần nhất, nhật ký biến động kèm Slide-over chi tiết, cây thư mục đang giám sát.
   - Thiết kế chuẩn **UI/UX Pro Max** (Pattern App Shell, Dark Mode OLED, `Fira Sans` / `Fira Code`, tối ưu thao tác chạm Android ≥ `44×44px`).
2. **Theo dõi Đầy đủ Biến động & Thời điểm (`UTC+7`):**
   - Phát hiện `CREATED`, `MODIFIED` (file thường qua `md5Checksum` + Google Docs/Sheets qua `version`/`modifiedTime`), `RENAMED`, `MOVED`, `TRASHED`, `DELETED`, `RESTORED`.
   - Hiển thị mốc thời gian `HH:mm:ss DD/MM/YYYY (UTC+7)`, người thao tác, đường dẫn đầy đủ; xuất báo cáo **CSV (`utf-8-sig`)** & **JSON**.
3. **Giám sát Đệ quy 2 Thư mục mặc định:**
   - **Thư mục giám sát chính:** `13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId`
   - **Thư mục cảnh báo khẩn khi xóa:** `1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy` (tự khử trùng lặp nếu nằm lồng nhau, cảnh báo cả khi di chuyển file ra khỏi thư mục bảo vệ).
4. **Quản lý File ID bảo vệ chỉ định (CRUD):**
   - Admin thêm bằng File ID hoặc dán URL Google Drive, bật/tắt, xóa, Export/Import JSON; Viewer chỉ xem (bảo vệ chặt bằng **PostgreSQL RLS**).
5. **Cảnh báo khẩn 3 lớp đồng thời:**
   - **Dashboard Realtime:** Banner đỏ nhấp nháy + còi âm thanh Web Audio API.
   - **Web Push Notification (VAPID chuẩn mở):** Gửi trực tiếp về Windows & Android PWA kể cả khi đóng trình duyệt.
   - **Telegram Bot:** Nhắn tin tức thì đầy đủ chi tiết sự cố.
6. **Đăng nhập & Phân quyền Bảo mật (`Admin` / `Viewer`):**
   - Email/Mật khẩu qua **Supabase Auth** + bảng `public.profiles` + **Row Level Security (RLS)**.

---

## Cấu trúc thư mục

```text
giamsat_drive/
├── .github/workflows/
│   ├── deploy-pages.yml            # Tự động deploy Frontend PWA lên GitHub Pages
│   └── drive-monitor.yml           # Tự động quét Google Drive 24/7 trên GitHub Actions
├── supabase/
│   ├── schema.sql                  # Schema PostgreSQL + Indexes + RLS + Realtime (chạy 1 lần)
│   └── functions/admin-actions/    # (Tùy chọn) Edge Function Test Telegram / Tạo User / Quét ngay
├── frontend/                       # React + TS + Tailwind + Supabase + VAPID Web Push PWA
├── worker/                         # Node.js TS Worker (Drive API v3 + Supabase + Telegram + Web Push)
├── desktop/                        # Wrapper pywebview đóng gói DriveGuard.exe
├── design-system/driveguard/       # Design System từ ui-ux-pro-max (MASTER.md, tokens.css)
├── DriveGuard.exe                  # Ứng dụng Desktop Windows chạy ngay (có sẵn Demo Mode)
├── driveguard-config.example.json  # Cấu hình runtime Supabase cho DriveGuard.exe
├── KhoiChay_DriveGuard.bat         # Mở nhanh bản Web PWA cục bộ trên Windows
└── KhoiChay_Worker_GiamSat.bat     # Chạy Worker quét Drive mỗi 60s trên máy tính Windows
```

---

## Khởi chạy nhanh trên Máy tính Windows

- **`DriveGuard-Setup.exe`** *(Khuyên dùng)*: Trình cài đặt chính thức lên ổ `C:` (mặc định `C:\Users\<User>\AppData\Local\Programs\DriveGuard`), mở **online trực tiếp từ GitHub Pages** (`https://thanhbb86.github.io/giamsat-drive/`) trong cửa sổ Windows độc lập (WebView2 gốc, KHÔNG dùng `localhost:5173`, KHÔNG chạy trên nền Chrome), tự tạo shortcut Desktop/Start Menu và hỗ trợ gỡ cài đặt chuẩn trong Windows Settings.
- **`DriveGuard.exe`**: Bản chạy trực tiếp (portable) không cần cài đặt — tự nạp `driveguard-config.json` (mở thẳng GitHub Pages online) và lưu bền vững phiên đăng nhập tại `%LOCALAPPDATA%\DriveGuard\webview_data`.
- **`KhoiChay_DriveGuard.bat`**: Mở nhanh bản Web PWA cục bộ tại `http://localhost:5173`.
- **`KhoiChay_Worker_GiamSat.bat`**: Chạy tiến trình quét Google Drive mỗi 60 giây trên máy tính Windows (song song hoặc thay thế GitHub Actions).

---

## Hướng dẫn Thiết lập GitHub + Supabase + Google Drive (5 bước)

### Bước 1: Thiết lập Supabase (Miễn phí)
1. Truy cập [supabase.com](https://supabase.com/) -> **New Project** (chọn Region `Singapore`).
2. Vào **SQL Editor -> New Query**, dán toàn bộ nội dung file `supabase/schema.sql` và bấm **Run**.
3. Vào **Project Settings -> API**, copy 3 giá trị:
   - `Project URL` (`SUPABASE_URL`)
   - `anon public` key (`SUPABASE_ANON_KEY`)
   - `service_role` key (`SUPABASE_SERVICE_ROLE_KEY` — **TUYỆT ĐỐI KHÔNG đưa lên Frontend!**)

### Bước 2: Tạo Google Service Account & Chia sẻ quyền 2 Thư mục Drive
1. Vào [Google Cloud Console](https://console.cloud.google.com/) -> bật **Google Drive API**.
2. Vào **IAM & Admin -> Service Accounts -> Create Service Account** -> tạo **Key JSON** tải về máy.
3. Share quyền **Người xem (Viewer)** cho email `...@...iam.gserviceaccount.com` trên 2 thư mục:
   - `https://drive.google.com/drive/u/0/folders/13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId`
   - `https://drive.google.com/drive/u/0/folders/1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy`

### Bước 3: Tạo Telegram Bot & Cặp khóa Web Push VAPID
1. Nhắn `@BotFather` tạo Bot lấy `TELEGRAM_BOT_TOKEN`, nhắn `@userinfobot` lấy Chat ID.
2. Tạo cặp khóa VAPID dùng cho Web Push Windows & Android:
   ```powershell
   cd worker
   npm install
   npm run vapid:generate
   ```

### Bước 4: Tạo tài khoản Admin đầu tiên trên Supabase
Sao chép `worker/.env.example` thành `worker/.env`, điền `SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY`, rồi chạy:
```powershell
cd worker
npm run bootstrap:admin -- admin@domain.com MatKhauManh123 "Quản trị viên"
```

### Bước 5: Đẩy lên GitHub để bật Hosting PWA (GitHub Pages) & Quét 24/7 (GitHub Actions)
1. Đẩy mã nguồn lên repository GitHub (có thể gõ `/push`).
2. Vào GitHub Repository -> **Settings -> Pages -> Source**: chọn **GitHub Actions**.
3. Vào **Settings -> Secrets and variables -> Actions -> Secrets** và thêm các Secret sau:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (nội dung 1 dòng JSON file Service Account)
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_DEFAULT_CHAT_ID`
   - `VAPID_PUBLIC_KEY`
   - `VAPID_PRIVATE_KEY`
   - `VAPID_SUBJECT` (ví dụ `mailto:admin@domain.com`)
4. Vào tab **Actions**:
   - Workflow **Deploy DriveGuard PWA to GitHub Pages** sẽ tự xuất bản ứng dụng tại `https://<username>.github.io/<repo>/`.
   - Workflow **DriveGuard 24/7 Google Drive Monitor** sẽ tự động quét Google Drive mỗi 5 phút 24/7 (và có nút **Run workflow** để chạy ngay bất cứ lúc nào).
5. *(Tùy chọn cho nút Test Telegram / Tạo tài khoản / Quét ngay từ giao diện)*: Deploy Edge Function `supabase/functions/admin-actions` bằng Supabase CLI và đặt secret `TELEGRAM_BOT_TOKEN` (cùng `GITHUB_PAT`, `GITHUB_REPO` nếu muốn kích hoạt workflow từ UI).

---

## Cài đặt trên Máy tính Windows & Điện thoại Android

- **Windows Desktop:** Dùng trực tiếp `DriveGuard.exe` (tạo file `driveguard-config.json` cạnh `.exe` từ mẫu `driveguard-config.example.json`), HOẶC mở link GitHub Pages trên Chrome/Edge -> bấm **Cài ứng dụng Windows**.
- **Điện thoại Android:** Mở link `https://<username>.github.io/<repo>/` bằng Google Chrome -> bấm **Cài lên thiết bị** (Menu 3 chấm -> Cài đặt ứng dụng) -> bấm **Bật thông báo đẩy** để nhận cảnh báo khẩn 24/7.
