"""
DriveGuard Windows Installer & Uninstaller (DriveGuard-Setup.exe)
Cài đặt trực tiếp DriveGuard.exe lên ổ C (mặc định: C:\\Users\\<User>\\AppData\\Local\\Programs\\DriveGuard),
chạy độc lập bằng cửa sổ Windows gốc (Edge WebView2) — KHÔNG chạy trên nền Chrome.
Tự tạo shortcut Desktop & Start Menu trỏ thẳng tới DriveGuard.exe và đăng ký gỡ cài đặt chuẩn Windows.
"""

from __future__ import annotations

import ctypes
import json
import os
import shutil
import subprocess
import sys
import threading
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, ttk
from typing import Callable

APP_NAME = "DriveGuard"
APP_DISPLAY_NAME = "DriveGuard — Giám sát Google Drive"
APP_VERSION = "2.0.0"
APP_PUBLISHER = "DriveGuard"
UNINSTALL_REG_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\DriveGuard"
PAYLOAD_FILES = ("DriveGuard.exe", "driveguard-config.json", "driveguard.ico")

BG_DARK = "#0F172A"
CARD_BG = "#1B2336"
BORDER_COLOR = "#334155"
TEXT_MAIN = "#F8FAFC"
TEXT_MUTED = "#94A3B8"
ACCENT_GREEN = "#22C55E"
ACCENT_DARK = "#0F172A"
DANGER_RED = "#EF4444"


def get_payload_dir() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS")) / "payload"
    return Path(__file__).resolve().parent.parent


def get_default_install_dir() -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
    if local_app_data:
        return Path(local_app_data) / "Programs" / APP_NAME
    return Path("C:/DriveGuard")


def get_desktop_dir() -> Path:
    try:
        import winreg

        with winreg.OpenKey(
            winreg.HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
        ) as key:
            raw, _ = winreg.QueryValueEx(key, "Desktop")
            expanded = os.path.expandvars(str(raw))
            if expanded:
                return Path(expanded)
    except Exception:
        pass
    return Path.home() / "Desktop"


def get_start_menu_dir() -> Path:
    appdata = os.environ.get("APPDATA", "").strip()
    if appdata:
        return Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / APP_NAME
    return Path.home() / "AppData" / "Roaming" / "Microsoft" / "Windows" / "Start Menu" / "Programs" / APP_NAME


def is_driveguard_running() -> bool:
    if os.name != "nt":
        return False
    try:
        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq DriveGuard.exe", "/NH"],
            capture_output=True,
            text=True,
            timeout=5,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return "DriveGuard.exe" in (out.stdout or "")
    except Exception:
        return False


def stop_running_driveguard() -> None:
    if os.name != "nt":
        return
    try:
        subprocess.run(
            ["taskkill", "/IM", "DriveGuard.exe", "/F"],
            capture_output=True,
            timeout=8,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
    except Exception:
        pass


def atomic_copy(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(dst.suffix + ".tmp")
    try:
        shutil.copy2(src, tmp)
        os.replace(tmp, dst)
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except Exception:
                pass


def create_windows_shortcut(
    shortcut_path: Path,
    target_path: Path,
    working_dir: Path,
    icon_path: Path,
    description: str,
    arguments: str = "",
) -> None:
    shortcut_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        import win32com.client  # type: ignore[import-untyped]

        shell = win32com.client.Dispatch("WScript.Shell")
        shortcut = shell.CreateShortCut(str(shortcut_path))
        shortcut.TargetPath = str(target_path)
        shortcut.Arguments = arguments
        shortcut.WorkingDirectory = str(working_dir)
        shortcut.IconLocation = f"{icon_path},0"
        shortcut.Description = description
        shortcut.save()
        return
    except Exception:
        pass

    # Fallback bằng PowerShell WScript.Shell nếu pywin32 COM gặp trục trặc
    ps_script = (
        "$s=(New-Object -COM WScript.Shell).CreateShortcut($env:DG_LNK);"
        "$s.TargetPath=$env:DG_TGT;"
        "$s.Arguments=$env:DG_ARG;"
        "$s.WorkingDirectory=$env:DG_DIR;"
        "$s.IconLocation=$env:DG_ICO;"
        "$s.Description=$env:DG_DSC;"
        "$s.Save()"
    )
    env = os.environ.copy()
    env.update(
        {
            "DG_LNK": str(shortcut_path),
            "DG_TGT": str(target_path),
            "DG_ARG": arguments,
            "DG_DIR": str(working_dir),
            "DG_ICO": f"{icon_path},0",
            "DG_DSC": description,
        }
    )
    subprocess.run(
        ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
        env=env,
        check=True,
        capture_output=True,
        timeout=10,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def register_uninstall_entry(install_dir: Path, estimated_kb: int) -> None:
    import winreg

    exe_path = install_dir / "DriveGuard.exe"
    icon_path = install_dir / "driveguard.ico"
    uninstall_exe = install_dir / "Uninstall.exe"

    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, UNINSTALL_REG_KEY) as key:
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, APP_DISPLAY_NAME)
        winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
        winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, APP_PUBLISHER)
        winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(install_dir))
        winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, str(icon_path if icon_path.exists() else exe_path))
        winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, f'"{uninstall_exe}" --uninstall')
        winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
        winreg.SetValueEx(key, "EstimatedSize", 0, winreg.REG_DWORD, max(1, estimated_kb))


def remove_uninstall_entry() -> None:
    import winreg

    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, UNINSTALL_REG_KEY)
    except FileNotFoundError:
        pass
    except Exception:
        pass


def install_payload_files(
    payload_dir: Path,
    install_dir: Path,
    on_progress: Callable[[int, str], None] | None = None,
) -> int:
    install_dir.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    total_steps = len(PAYLOAD_FILES) + 1

    for idx, filename in enumerate(PAYLOAD_FILES, start=1):
        src = payload_dir / filename
        if not src.exists():
            raise FileNotFoundError(f"Thiếu tệp trong bộ cài đặt: {filename}")
        if on_progress:
            on_progress(int((idx / (total_steps + 1)) * 80), f"Đang chép {filename}...")
        dst = install_dir / filename
        atomic_copy(src, dst)
        total_bytes += dst.stat().st_size

    # Ghi tệp metadata cài đặt
    meta = {
        "appName": APP_NAME,
        "version": APP_VERSION,
        "installDir": str(install_dir),
    }
    meta_tmp = install_dir / "install-meta.json.tmp"
    meta_dst = install_dir / "install-meta.json"
    meta_tmp.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(meta_tmp, meta_dst)

    # Sao chép trình cài đặt thành Uninstall.exe nếu đang chạy bản đóng gói .exe
    if getattr(sys, "frozen", False):
        if on_progress:
            on_progress(82, "Đang tạo trình gỡ cài đặt...")
        uninstall_dst = install_dir / "Uninstall.exe"
        current_exe = Path(sys.executable).resolve()
        if current_exe != uninstall_dst.resolve():
            atomic_copy(current_exe, uninstall_dst)
            total_bytes += uninstall_dst.stat().st_size

    return total_bytes // 1024


def run_uninstall_flow() -> None:
    root = tk.Tk()
    root.withdraw()
    try:
        install_dir = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else get_default_install_dir()
        confirm = messagebox.askyesno(
            "Gỡ cài đặt DriveGuard",
            f"Bạn có chắc muốn gỡ cài đặt {APP_DISPLAY_NAME}\nkhỏi thư mục:\n{install_dir}?",
        )
        if not confirm:
            return

        remove_data = messagebox.askyesno(
            "Xóa dữ liệu đăng nhập cục bộ?",
            "Bạn có muốn xóa luôn phiên đăng nhập đã lưu trên máy này không?",
            default=messagebox.NO,
        )

        if is_driveguard_running():
            stop_running_driveguard()

        # Xóa shortcut Desktop & Start Menu
        desktop_lnk = get_desktop_dir() / f"{APP_NAME}.lnk"
        if desktop_lnk.exists():
            try:
                desktop_lnk.unlink()
            except Exception:
                pass

        start_dir = get_start_menu_dir()
        if start_dir.exists():
            shutil.rmtree(start_dir, ignore_errors=True)

        remove_uninstall_entry()

        for fname in (*PAYLOAD_FILES, "install-meta.json"):
            fpath = install_dir / fname
            if fpath.exists():
                try:
                    fpath.unlink()
                except Exception:
                    pass

        if remove_data:
            local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
            if local_app_data:
                data_dir = Path(local_app_data) / APP_NAME
                if data_dir.exists():
                    shutil.rmtree(data_dir, ignore_errors=True)

        messagebox.showinfo("DriveGuard", "Đã gỡ cài đặt DriveGuard thành công.")

        # Tự xóa Uninstall.exe & thư mục cài đặt rỗng sau khi tiến trình kết thúc
        if getattr(sys, "frozen", False) and (install_dir / "Uninstall.exe").exists():
            target_exe = str(install_dir / "Uninstall.exe")
            target_dir = str(install_dir)
            cmd = f'ping 127.0.0.1 -n 3 >nul & del /f /q "{target_exe}" & rmdir "{target_dir}"'
            subprocess.Popen(
                ["cmd.exe", "/c", cmd],
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)
                | getattr(subprocess, "DETACHED_PROCESS", 0),
                close_fds=True,
            )
    finally:
        root.destroy()


class InstallerApp:
    def __init__(self) -> None:
        self.root = tk.Tk()
        self.root.title(f"Cài đặt {APP_DISPLAY_NAME}")
        self.root.geometry("560x420")
        self.root.resizable(False, False)
        self.root.configure(bg=BG_DARK)

        icon_path = get_payload_dir() / "driveguard.ico"
        if icon_path.exists():
            try:
                self.root.iconbitmap(str(icon_path))
            except Exception:
                pass

        self.install_dir_var = tk.StringVar(value=str(get_default_install_dir()))
        self.desktop_shortcut_var = tk.BooleanVar(value=True)
        self.start_menu_var = tk.BooleanVar(value=True)
        self.launch_after_var = tk.BooleanVar(value=True)
        self.status_var = tk.StringVar(value="Sẵn sàng cài đặt DriveGuard độc lập trên Windows.")
        self.installing = False

        self._center_window()
        self._configure_styles()
        self._build_ui()

    def _center_window(self) -> None:
        self.root.update_idletasks()
        w, h = 560, 420
        x = (self.root.winfo_screenwidth() - w) // 2
        y = (self.root.winfo_screenheight() - h) // 2
        self.root.geometry(f"{w}x{h}+{x}+{y}")

    def _configure_styles(self) -> None:
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure(
            "DG.Horizontal.TProgressbar",
            troughcolor=BG_DARK,
            background=ACCENT_GREEN,
            bordercolor=BORDER_COLOR,
            lightcolor=ACCENT_GREEN,
            darkcolor=ACCENT_GREEN,
            thickness=12,
        )

    def _build_ui(self) -> None:
        header = tk.Frame(self.root, bg=CARD_BG, padx=24, pady=18)
        header.pack(fill="x")

        tk.Label(
            header,
            text="Cài đặt DriveGuard cho Windows",
            bg=CARD_BG,
            fg=TEXT_MAIN,
            font=("Segoe UI", 16, "bold"),
            anchor="w",
        ).pack(fill="x")

        tk.Label(
            header,
            text=f"Phiên bản {APP_VERSION} • Chạy online trực tiếp từ GitHub (không localhost, không Chrome)",
            bg=CARD_BG,
            fg=TEXT_MUTED,
            font=("Segoe UI", 9),
            anchor="w",
        ).pack(fill="x", pady=(4, 0))

        body = tk.Frame(self.root, bg=BG_DARK, padx=24, pady=18)
        body.pack(fill="both", expand=True)

        tk.Label(
            body,
            text="Thư mục cài đặt trên máy tính (mặc định ổ C):",
            bg=BG_DARK,
            fg=TEXT_MAIN,
            font=("Segoe UI", 10, "bold"),
            anchor="w",
        ).pack(fill="x")

        path_row = tk.Frame(body, bg=BG_DARK)
        path_row.pack(fill="x", pady=(6, 14))

        self.path_entry = tk.Entry(
            path_row,
            textvariable=self.install_dir_var,
            bg=CARD_BG,
            fg=TEXT_MAIN,
            insertbackground=TEXT_MAIN,
            relief="flat",
            font=("Consolas", 9),
            highlightthickness=1,
            highlightbackground=BORDER_COLOR,
            highlightcolor=ACCENT_GREEN,
        )
        self.path_entry.pack(side="left", fill="x", expand=True, ipady=7, padx=(0, 8))

        self.browse_btn = tk.Button(
            path_row,
            text="Chọn thư mục...",
            command=self._choose_dir,
            bg=CARD_BG,
            fg=TEXT_MAIN,
            activebackground=BORDER_COLOR,
            activeforeground=TEXT_MAIN,
            relief="flat",
            font=("Segoe UI", 9),
            padx=12,
            pady=6,
            cursor="hand2",
            highlightthickness=1,
            highlightbackground=BORDER_COLOR,
        )
        self.browse_btn.pack(side="right")

        opts_card = tk.Frame(
            body,
            bg=CARD_BG,
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=BORDER_COLOR,
        )
        opts_card.pack(fill="x", pady=(0, 14))

        cb_kwargs = {
            "bg": CARD_BG,
            "fg": TEXT_MAIN,
            "selectcolor": BG_DARK,
            "activebackground": CARD_BG,
            "activeforeground": TEXT_MAIN,
            "font": ("Segoe UI", 9),
            "anchor": "w",
            "cursor": "hand2",
        }
        tk.Checkbutton(
            opts_card,
            text="Tạo biểu tượng (Shortcut) trực tiếp tới DriveGuard.exe trên Desktop",
            variable=self.desktop_shortcut_var,
            **cb_kwargs,
        ).pack(fill="x", pady=2)

        tk.Checkbutton(
            opts_card,
            text="Thêm DriveGuard vào Start Menu & danh sách Ứng dụng Windows",
            variable=self.start_menu_var,
            **cb_kwargs,
        ).pack(fill="x", pady=2)

        tk.Checkbutton(
            opts_card,
            text="Tự động mở DriveGuard ngay sau khi cài đặt hoàn tất",
            variable=self.launch_after_var,
            **cb_kwargs,
        ).pack(fill="x", pady=2)

        self.status_label = tk.Label(
            body,
            textvariable=self.status_var,
            bg=BG_DARK,
            fg=TEXT_MUTED,
            font=("Segoe UI", 9),
            anchor="w",
        )
        self.status_label.pack(fill="x", pady=(2, 6))

        self.progress = ttk.Progressbar(
            body,
            style="DG.Horizontal.TProgressbar",
            mode="determinate",
            maximum=100,
            value=0,
        )
        self.progress.pack(fill="x")

        footer = tk.Frame(self.root, bg=CARD_BG, padx=24, pady=14)
        footer.pack(fill="x", side="bottom")

        self.cancel_btn = tk.Button(
            footer,
            text="Đóng",
            command=self._on_cancel,
            bg=CARD_BG,
            fg=TEXT_MUTED,
            activebackground=BORDER_COLOR,
            activeforeground=TEXT_MAIN,
            relief="flat",
            font=("Segoe UI", 9),
            padx=16,
            pady=8,
            cursor="hand2",
            highlightthickness=1,
            highlightbackground=BORDER_COLOR,
        )
        self.cancel_btn.pack(side="right", padx=(8, 0))

        self.install_btn = tk.Button(
            footer,
            text="Cài đặt ngay",
            command=self._start_install,
            bg=ACCENT_GREEN,
            fg=ACCENT_DARK,
            activebackground="#16A34A",
            activeforeground=ACCENT_DARK,
            relief="flat",
            font=("Segoe UI", 10, "bold"),
            padx=22,
            pady=8,
            cursor="hand2",
        )
        self.install_btn.pack(side="right")

    def _choose_dir(self) -> None:
        selected = filedialog.askdirectory(
            title="Chọn thư mục cài đặt DriveGuard",
            initialdir=self.install_dir_var.get() or "C:/",
        )
        if selected:
            target = Path(selected)
            if target.name.lower() != APP_NAME.lower():
                target = target / APP_NAME
            self.install_dir_var.set(str(target))

    def _on_cancel(self) -> None:
        if not self.installing:
            self.root.destroy()

    def _set_progress(self, value: int, text: str, color: str = TEXT_MUTED) -> None:
        def _apply() -> None:
            self.progress["value"] = value
            self.status_var.set(text)
            self.status_label.configure(fg=color)

        self.root.after(0, _apply)

    def _start_install(self) -> None:
        raw_dir = self.install_dir_var.get().strip()
        if not raw_dir:
            messagebox.showwarning("Thiếu đường dẫn", "Vui lòng chọn thư mục cài đặt trên máy tính.")
            return

        install_dir = Path(raw_dir).resolve()
        if is_driveguard_running():
            if not messagebox.askyesno(
                "DriveGuard đang mở",
                "Ứng dụng DriveGuard đang chạy. Bạn có muốn đóng ứng dụng để tiếp tục cài đặt không?",
            ):
                return
            stop_running_driveguard()

        self.installing = True
        self.install_btn.configure(state="disabled")
        self.browse_btn.configure(state="disabled")
        self.path_entry.configure(state="disabled")
        self.cancel_btn.configure(state="disabled")

        thread = threading.Thread(target=self._run_install_worker, args=(install_dir,), daemon=True)
        thread.start()

    def _run_install_worker(self, install_dir: Path) -> None:
        try:
            payload_dir = get_payload_dir()
            estimated_kb = install_payload_files(payload_dir, install_dir, self._set_progress)

            exe_path = install_dir / "DriveGuard.exe"
            icon_path = install_dir / "driveguard.ico"

            if self.desktop_shortcut_var.get():
                self._set_progress(88, "Đang tạo shortcut trên Desktop...")
                create_windows_shortcut(
                    shortcut_path=get_desktop_dir() / f"{APP_NAME}.lnk",
                    target_path=exe_path,
                    working_dir=install_dir,
                    icon_path=icon_path,
                    description=APP_DISPLAY_NAME,
                )

            if self.start_menu_var.get():
                self._set_progress(93, "Đang thêm vào Start Menu & Apps...")
                sm_dir = get_start_menu_dir()
                create_windows_shortcut(
                    shortcut_path=sm_dir / f"{APP_NAME}.lnk",
                    target_path=exe_path,
                    working_dir=install_dir,
                    icon_path=icon_path,
                    description=APP_DISPLAY_NAME,
                )
                uninstall_exe = install_dir / "Uninstall.exe"
                if uninstall_exe.exists():
                    create_windows_shortcut(
                        shortcut_path=sm_dir / f"Gỡ cài đặt {APP_NAME}.lnk",
                        target_path=uninstall_exe,
                        working_dir=install_dir,
                        icon_path=icon_path,
                        description=f"Gỡ cài đặt {APP_DISPLAY_NAME}",
                        arguments="--uninstall",
                    )

            self._set_progress(97, "Đang đăng ký gỡ cài đặt trong Windows...")
            register_uninstall_entry(install_dir, estimated_kb)

            self._set_progress(100, f"Hoàn tất! Đã cài đặt tại {install_dir}", ACCENT_GREEN)

            def _finish() -> None:
                self.installing = False
                if self.launch_after_var.get() and exe_path.exists():
                    try:
                        subprocess.Popen([str(exe_path)], cwd=str(install_dir))
                    except Exception:
                        pass
                messagebox.showinfo(
                    "Cài đặt thành công",
                    f"Đã cài đặt {APP_DISPLAY_NAME} trực tiếp tại:\n{install_dir}\n\n"
                    "Từ bây giờ anh có thể mở bằng shortcut DriveGuard trên Desktop\n"
                    "(chạy online trực tiếp từ https://thanhbb86.github.io/giamsat-drive/, không dùng localhost hay Chrome).",
                )
                self.root.destroy()

            self.root.after(200, _finish)
        except Exception as exc:
            self._set_progress(0, f"Lỗi cài đặt: {exc}", DANGER_RED)

            def _error() -> None:
                self.installing = False
                self.install_btn.configure(state="normal")
                self.browse_btn.configure(state="normal")
                self.path_entry.configure(state="normal")
                self.cancel_btn.configure(state="normal")
                messagebox.showerror(
                    "Cài đặt thất bại",
                    f"Không thể cài đặt DriveGuard vào {install_dir}:\n\n{exc}",
                )

            self.root.after(0, _error)

    def run(self) -> None:
        self.root.mainloop()


def main() -> None:
    if os.name == "nt":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("DriveGuard.Installer.Setup")
        except Exception:
            pass

    if "--uninstall" in sys.argv:
        run_uninstall_flow()
        return

    app = InstallerApp()
    app.run()


if __name__ == "__main__":
    main()
