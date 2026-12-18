@echo off
chcp 65001 >nul
title DriveGuard - Giao dien Giam sat Google Drive (Supabase)
setlocal

set "ROOT_DIR=%~dp0"
set "FRONTEND_DIR=%ROOT_DIR%frontend"
set "NODE_OPTIONS=--use-system-ca"

echo ========================================================
echo   DRIVEGUARD - KHOI CHAY GIAO DIEN TREN MAY TINH
echo ========================================================
echo.

if not exist "%FRONTEND_DIR%\node_modules" (
    echo [1/2] Dang cai dat thu vien Frontend lan dau...
    cd /d "%FRONTEND_DIR%"
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien that bai. Kiem tra Node.js va mang Internet.
        pause
        exit /b 1
    )
)

if not exist "%FRONTEND_DIR%\.env" (
    echo [LUU Y] Chua tim thay file frontend\.env
    echo        Ung dung van mo duoc o Che do Xem thu Demo.
    echo        De ket noi Supabase that, tao frontend\.env tu frontend\.env.example.
    echo.
)

echo [2/2] Dang khoi dong may chu giao dien tai http://localhost:5173 ...
echo       (Giu cua so nay mo khi su dung ung dung; nhan Ctrl+C de tat)
echo.

cd /d "%FRONTEND_DIR%"
call npm run dev -- --port 5173 --open

if errorlevel 1 (
    echo.
    echo [LOI] Khong the khoi chay ung dung. Vui long xem thong bao o tren.
    pause
)
endlocal
