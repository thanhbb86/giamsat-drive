# PLAN — Hệ thống Giám sát Google Drive Trực tuyến (DriveGuard PWA — GitHub + Supabase)

## 1. Mục tiêu & Phạm vi (Scope)

### Mục đích
Xây dựng ứng dụng giám sát Google Drive 24/7 đa nền tảng (Web App **PWA** cài đặt trực tiếp trên **Windows & Android**, kèm bản đóng gói **Desktop Windows `DriveGuard.exe`**), sử dụng hạ tầng **100% miễn phí không cần thẻ thanh toán**: **GitHub (Pages + Actions 24/7)** kết hợp **Supabase (Auth, PostgreSQL, Realtime, RLS)** và **Google Drive API v3 (Service Account)**.

### Phạm vi thư mục & đối tượng giám sát
- **Thư mục giám sát chính (Đệ quy toàn bộ thư mục con):**
  - URL: `https://drive.google.com/drive/u/0/folders/13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId`
  - Folder ID: `13Qj0hHlo8Tfr2fuM7-O1WfEmgLSK8uId`
- **Thư mục cảnh báo khẩn (Bất kỳ file/folder nào bên trong bị xóa hoặc di chuyển ra ngoài đều kích hoạt Critical Alert):**
  - URL: `https://drive.google.com/drive/u/0/folders/1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy`
  - Folder ID: `1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy`
- **Danh sách File ID bảo vệ chỉ định (Protected Files):**
  - Admin thêm bằng File ID hoặc dán URL Google Drive, bật/tắt, xóa, Export/Import JSON ngay trên UI.

### Tiêu chí nghiệm thu (Acceptance Criteria)
- [x] **AC1 — Dashboard & Giám sát đầy đủ:** Hiển thị tổng quan số file/folder, biểu đồ biến động 7 ngày, bảng lịch sử đầy đủ `CREATED`, `MODIFIED`, `RENAMED`, `MOVED`, `TRASHED`, `DELETED`, `RESTORED`, cây thư mục trực quan, bộ lọc & xuất CSV (`utf-8-sig`) / JSON.
- [x] **AC2 — Thời điểm chính xác:** Lưu chuẩn ISO 8601 UTC trên PostgreSQL, hiển thị rõ `HH:mm:ss DD/MM/YYYY (UTC+7)`, kèm người thao tác và đường dẫn đầy đủ.
- [x] **AC3 — Cảnh báo khẩn đa kênh:** Xóa/thùng rác/di chuyển ra ngoài thư mục `1rpL3TfsWP_RVW5ooUD1FQ7FvjYCjdWXy` hoặc xóa File ID chỉ định lập tức phát: Banner đỏ + còi âm thanh Realtime (Supabase Realtime), Web Push Notification chuẩn VAPID (Windows & Android), và tin nhắn **Telegram Bot**.
- [x] **AC4 — Quản lý File ID chỉ định:** Admin thêm/bớt/bật-tắt/Export-Import JSON; Viewer chỉ xem (bảo vệ bằng PostgreSQL RLS).
- [x] **AC5 — Cài đặt trên Windows & Android + UI/UX Pro Max:** PWA deploy tự động lên **GitHub Pages** (HTTPS, cài đặt trên Windows & Android), kèm bản **`DriveGuard.exe`** cài trên Windows; tuân thủ Design System `design-system/driveguard/MASTER.md` (`ui-ux-pro-max`).
- [x] **AC6 — Đăng nhập & Phân quyền Bảo mật:** Đăng nhập Email/Mật khẩu qua **Supabase Auth**, phân quyền `admin` / `viewer` bảo vệ ở tầng **Row Level Security (RLS)**; toàn bộ secret (`SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `TELEGRAM_BOT_TOKEN`, `VAPID_PRIVATE_KEY`) chỉ nằm trong GitHub Secrets / Worker `.env` phía Backend.

---

## 2. Ràng buộc kỹ thuật (Technical Constraints)

- **Kiến trúc Web App PWA + Desktop EXE + Cloud Backend (GitHub + Supabase):**
  - **Frontend (`frontend/`):** React 19 + TypeScript + Vite + Tailwind CSS v4 + `vite-plugin-pwa` + `@supabase/supabase-js` + `lucide-react` + `recharts` + `HashRouter` (tương thích hoàn hảo GitHub Pages subpath & `DriveGuard.exe`).
  - **Database, Auth & Realtime (`supabase/`):** Supabase PostgreSQL (`profiles`, `drive_items`, `drive_events`, `urgent_alerts`, `protected_files`, `app_settings`, `sync_status`, `sync_lock`, `push_subscriptions`), Supabase Auth (Email/Password), Supabase Realtime (`postgres_changes`), bảo vệ bằng **Row Level Security (RLS)**, tùy chọn Supabase Edge Function (`admin-actions`) cho quản trị nâng cao.
  - **Worker Giám sát 24/7 (`worker/` + `.github/workflows/drive-monitor.yml`):**
    - Node.js 20 + TypeScript + `googleapis` (Google Drive API v3 Service Account) + `@supabase/supabase-js` (Service Role) + `web-push` (VAPID chuẩn Web Push cho Windows & Android) + Telegram Bot API.
    - Chạy tự động 24/7 trên **GitHub Actions** (`cron: '*/5 * * * *'` + `workflow_dispatch`) HOẶC chạy cục bộ mỗi 60 giây qua `KhoiChay_Worker_GiamSat.bat`.
  - **Hosting PWA (`.github/workflows/deploy-pages.yml`):** Tự động build & deploy lên **GitHub Pages** miễn phí có HTTPS chuẩn PWA.
  - **Windows Desktop App (`desktop/` -> `DriveGuard.exe`):** `pywebview` + `PyInstaller`, nạp cấu hình động qua `driveguard-config.json` (không cần build lại `.exe` khi đổi Supabase project), giữ chế độ Xem thử Demo khi chưa cấu hình Supabase.
- **Thiết kế Giao diện (`ui-ux-pro-max`):** Giữ nguyên toàn bộ Design System tại `design-system/driveguard/MASTER.md` và `tokens.css` (App Shell, Dark Mode OLED, `Fira Sans` / `Fira Code`, SVG `lucide-react`, touch target ≥ `44×44px`, `prefers-reduced-motion`).
- **Độ ổn định & Bảo mật:** Mọi gọi API bọc `try-catch-finally` với timeout tối đa 15s, khóa phân tán chống chạy chồng chéo (`sync_lock`), Idempotency Key chống bắn cảnh báo trùng lặp, dọn dẹp mọi Supabase Realtime channel / EventListener / AudioContext khi unmount.

---

## 3. Cấu trúc thư mục & File tác động

```text
giamsat_drive/
├── PLAN.md
├── GEMINI.md
├── README.md
├── .gitignore
├── DriveGuard.exe                           # Ứng dụng Desktop Windows đóng gói từ desktop/
├── driveguard-config.example.json           # Cấu hình runtime Supabase/VAPID cho DriveGuard.exe
├── KhoiChay_DriveGuard.bat                  # Chạy nhanh Web PWA cục bộ trên Windows
├── KhoiChay_Worker_GiamSat.bat              # Chạy Worker quét Drive mỗi 60s trên máy tính
├── .github/
│   └── workflows/
│       ├── deploy-pages.yml                 # Tự động build & deploy PWA lên GitHub Pages
│       └── drive-monitor.yml                # Tự động quét Google Drive 24/7 trên GitHub Actions
├── supabase/
│   ├── schema.sql                           # Toàn bộ bảng PostgreSQL, Indexes, RLS Policies & Realtime
│   └── functions/
│       └── admin-actions/
│           └── index.ts                     # (Tùy chọn) Edge Function quản lý User / Test Telegram / Quét ngay
├── design-system/driveguard/                # Design System ui-ux-pro-max (giữ nguyên)
├── desktop/                                 # Wrapper pywebview đóng gói DriveGuard.exe
├── frontend/                                # React + TS + Tailwind + Supabase + VAPID Web Push PWA
└── worker/                                  # Node.js TS Drive Monitor Worker + Unit Tests + Scripts
```

---

## 4. Kế hoạch triển khai (Checklist)

- [x] **Task 1 — Cập nhật `PLAN.md` & `GEMINI.md` sang kiến trúc GitHub + Supabase**
- [x] **Task 2 — Dọn tệp Firebase cũ, tạo `supabase/schema.sql` (Tables + RLS + Realtime) & Edge Function**
- [x] **Task 3 — Xây dựng `worker/` (Google Drive Service Account + Diff Engine + Supabase + Telegram + VAPID Web Push + Unit Tests + Scripts) & GitHub Actions Workflows**
- [x] **Task 4 — Chuyển đổi toàn bộ `frontend/` sang `@supabase/supabase-js`, Realtime `postgres_changes`, VAPID Push SW & HashRouter**
- [x] **Task 5 — Cập nhật `desktop/`, `driveguard-config.example.json`, các file `.bat` & đóng gói lại `DriveGuard.exe`**
- [x] **Task 6 — Kiểm thử toàn diện (`worker` tests + build, `frontend` build, `DriveGuard.exe` smoke test) & cập nhật `README.md`**

---

## 5. Rủi ro & Phòng tránh

| Rủi ro đặc thù | Giải pháp phòng tránh |
| :--- | :--- |
| **GitHub Pages chạy ở subpath `/<repo>/`** | Dùng `HashRouter` + cấu hình Vite `base` tự động theo biến môi trường `VITE_BASE_PATH` để mọi route, icon và Service Worker hoạt động chuẩn 100%. |
| **GitHub Actions Cron tối thiểu mỗi 5 phút** | Dùng GitHub Actions làm bộ quét Cloud 24/7 dự phòng miễn phí, kết hợp hỗ trợ nút `Quét ngay` (`workflow_dispatch`) và `KhoiChay_Worker_GiamSat.bat` chạy mỗi 60 giây trên máy tính khi cần độ trễ dưới 1 phút. |
| **Chặn rò rỉ dữ liệu & leo thang quyền trên Supabase** | Bật **RLS** trên mọi bảng; dùng hàm `SECURITY DEFINER` kiểm tra `profiles.role` & `active = true`; cấm client tự sửa `role` hoặc ghi vào bảng log `drive_events` / `drive_items`. |
| **VAPID Web Push thay cho FCM** | Dùng chuẩn mở Web Push (`web-push` + `PushManager.subscribe` + `public/push-sw.js`) hoạt động ổn định trên cả Chrome/Edge Windows lẫn Chrome Android mà không cần Firebase. |
