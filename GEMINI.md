# GEMINI.md — Nhật ký Kỹ thuật & Quy ước Dự án DriveGuard

## Tổng quan Kiến trúc (GitHub + Supabase)
- **Frontend (`frontend/`):** React 19 + TypeScript + Tailwind CSS v4 + Vite PWA (`vite-plugin-pwa`) + `@supabase/supabase-js` + Web Push chuẩn VAPID, tuân thủ Design System `ui-ux-pro-max` tại `design-system/driveguard/MASTER.md` và `tokens.css`.
- **Database & Auth (`supabase/`):** Supabase PostgreSQL + Supabase Auth (Email/Password) + Supabase Realtime (`postgres_changes`) + PostgreSQL Row Level Security (RLS `admin`/`viewer`) + tùy chọn Edge Function `admin-actions`.
- **Backend Worker & CI/CD (`worker/` + `.github/workflows/`):** Node.js 20 TypeScript + Google Drive API v3 (Service Account) + Telegram Bot API + `web-push` (VAPID), chạy 24/7 trên GitHub Actions (`drive-monitor.yml`) hoặc cục bộ trên Windows (`KhoiChay_Worker_GiamSat.bat`), hosting PWA trên GitHub Pages (`deploy-pages.yml`).
- **Desktop Windows (`desktop/` -> `DriveGuard.exe`):** `pywebview` + `PyInstaller`, nạp cấu hình động qua `driveguard-config.json`.

## Lưu ý Môi trường Windows cục bộ
- Nếu gặp lỗi `UNABLE_TO_VERIFY_LEAF_SIGNATURE` khi chạy `npm install` trên Windows có proxy/chứng chỉ hệ thống, sử dụng biến môi trường chuẩn của Node.js: `$env:NODE_OPTIONS="--use-system-ca"`.

## DANH SÁCH LỖI ĐÃ KHÓA
- *(Chưa có lỗi phát sinh từ người dùng cần khóa — mọi bản vá sau này sẽ được gắn `# @FIXED:` / `// @FIXED:` và ghi nhận tại đây).*
