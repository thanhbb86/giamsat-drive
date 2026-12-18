@echo off
chcp 65001 >nul
title DriveGuard - Bo Quet Giam Sat Google Drive 24/7 (Supabase Worker)
setlocal

set "ROOT_DIR=%~dp0"
set "WORKER_DIR=%ROOT_DIR%worker"
set "NODE_OPTIONS=--use-system-ca"

echo ========================================================
echo   DRIVEGUARD - KHOI CHAY WORKER GIAM SAT GOOGLE DRIVE
echo ========================================================
echo.

if not exist "%WORKER_DIR%\node_modules" (
    echo [1/2] Dang cai dat thu vien Worker lan dau...
    cd /d "%WORKER_DIR%"
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien that bai. Kiem tra Node.js va mang Internet.
        pause
        exit /b 1
    )
)

if not exist "%WORKER_DIR%\.env" (
    echo [CANH BAO] Chua tim thay file worker\.env
    echo            Vui long tao worker\.env tu worker\.env.example
    echo            va dien SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, Service Account JSON, Telegram Token.
    echo.
    pause
    exit /b 1
)

echo [2/2] Dang chay bo quet giam sat Google Drive dinh ky (moi 60 giay)...
echo       (Giu cua so nay mo de theo doi 24/7; nhan Ctrl+C de dung)
echo.

cd /d "%WORKER_DIR%"
call npm run worker:watch

if errorlevel 1 (
    echo.
    echo [LOI] Worker dung dot ngot. Kiem tra lai cau hinh trong worker\.env.
    pause
)
endlocal
