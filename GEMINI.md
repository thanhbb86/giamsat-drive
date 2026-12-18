# GEMINI.md — Nhật ký Kỹ thuật & Quy ước Dự án DriveGuard

## Tổng quan Kiến trúc (GitHub + Supabase)
- **Frontend (`frontend/`):** React 19 + TypeScript + Tailwind CSS v4 + Vite PWA (`vite-plugin-pwa`) + `@supabase/supabase-js` + Web Push chuẩn VAPID, tuân thủ Design System `ui-ux-pro-max` tại `design-system/driveguard/MASTER.md` và `tokens.css`.
- **Database & Auth (`supabase/`):** Supabase PostgreSQL + Supabase Auth (Email/Password) + Supabase Realtime (`postgres_changes`) + PostgreSQL Row Level Security (RLS `admin`/`viewer`) + tùy chọn Edge Function `admin-actions`.
- **Backend Worker & CI/CD (`worker/` + `.github/workflows/`):** Node.js 20 TypeScript + Google Drive API v3 (Service Account) + Telegram Bot API + `web-push` (VAPID), chạy 24/7 trên GitHub Actions (`drive-monitor.yml`) hoặc cục bộ trên Windows (`KhoiChay_Worker_GiamSat.bat`), hosting PWA trên GitHub Pages (`deploy-pages.yml`).
- **Desktop Windows (`desktop/` -> `DriveGuard.exe`):** `pywebview` + `PyInstaller`, nạp cấu hình động qua `driveguard-config.json`.

## Lưu ý Môi trường Windows cục bộ
- Nếu gặp lỗi `UNABLE_TO_VERIFY_LEAF_SIGNATURE` khi chạy `npm install` trên Windows có proxy/chứng chỉ hệ thống, sử dụng biến môi trường chuẩn của Node.js: `$env:NODE_OPTIONS="--use-system-ca"`.

## DANH SÁCH LỖI ĐÃ KHÓA
- **Lỗi `@supabase/supabase-js@2.120+` trên GitHub Actions Node 20 (`Error: Node.js detected but native WebSocket not found`):** Đã cố định nâng `node-version: 22` trong `.github/workflows/drive-monitor.yml` và `.github/workflows/deploy-pages.yml` (`engines.node >= 22` trong `worker/package.json`). Không hạ về Node 20.
