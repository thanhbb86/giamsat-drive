"""
DriveGuard Desktop App (Windows .exe)
Chạy giao diện DriveGuard trong cửa sổ Windows gốc độc lập (Edge WebView2 qua pywebview),
KHÔNG phụ thuộc trình duyệt Chrome, tự phục vụ frontend/dist trên cổng nội bộ cố định
và lưu phiên đăng nhập bền vững tại %LOCALAPPDATA%\\DriveGuard\\webview_data.
"""

from __future__ import annotations

import ctypes
import functools
import json
import mimetypes
import os
import socket
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import webview

APP_USER_MODEL_ID = "DriveGuard.Desktop.App"
MUTEX_NAME = "Local\\DriveGuard_Desktop_SingleInstance"
DEFAULT_LOCAL_PORT = 47517
ERROR_ALREADY_EXISTS = 183


def get_app_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def get_web_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS")) / "web"
    return Path(__file__).resolve().parent.parent / "frontend" / "dist"


def get_icon_path(app_dir: Path) -> str | None:
    candidates = [app_dir / "driveguard.ico"]
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        candidates.append(Path(getattr(sys, "_MEIPASS")) / "driveguard.ico")
    candidates.append(Path(__file__).resolve().parent / "driveguard.ico")
    for path in candidates:
        if path.exists():
            return str(path)
    return None


def get_data_dir(app_dir: Path) -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA", "").strip()
    if local_app_data:
        target = Path(local_app_data) / "DriveGuard" / "webview_data"
    else:
        target = app_dir / "data" / "webview_data"
    target.mkdir(parents=True, exist_ok=True)
    return target


def load_external_config(app_dir: Path) -> dict[str, Any]:
    cfg_path = app_dir / "driveguard-config.json"
    if not cfg_path.exists():
        return {}
    try:
        return json.loads(cfg_path.read_text(encoding="utf-8-sig"))
    except Exception:
        return {}


def show_message_box(title: str, message: str, flags: int = 0x40) -> None:
    try:
        ctypes.windll.user32.MessageBoxW(0, message, title, flags)
    except Exception:
        pass


def acquire_single_instance_mutex() -> int | None:
    if os.name != "nt":
        return None
    try:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
        if not handle:
            return None
        if kernel32.GetLastError() == ERROR_ALREADY_EXISTS:
            kernel32.CloseHandle(handle)
            return -1
        return handle
    except Exception:
        return None


def release_mutex(handle: int | None) -> None:
    if os.name != "nt" or not handle or handle == -1:
        return
    try:
        ctypes.windll.kernel32.CloseHandle(handle)
    except Exception:
        pass


class DriveGuardRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, directory: str, runtime_config: dict[str, Any], **kwargs: Any):
        self._runtime_config = runtime_config
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        return

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        req_path = parsed.path

        if req_path == "/runtime-config.js":
            payload = (
                "window.__DRIVEGUARD_CONFIG__ = "
                + json.dumps(self._runtime_config, ensure_ascii=False)
                + ";\n"
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        # SPA fallback: nếu không tồn tại tệp tĩnh tương ứng thì trả về index.html
        rel = req_path.lstrip("/")
        candidate = Path(self.directory) / rel
        if rel and not candidate.exists():
            self.path = "/index.html"

        super().do_GET()


def start_embedded_server(
    web_root: Path,
    runtime_config: dict[str, Any],
    preferred_port: int = DEFAULT_LOCAL_PORT,
) -> tuple[ThreadingHTTPServer, int]:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("image/svg+xml", ".svg")

    handler_cls = functools.partial(
        DriveGuardRequestHandler,
        directory=str(web_root),
        runtime_config=runtime_config,
    )

    try:
        server = ThreadingHTTPServer(("127.0.0.1", preferred_port), handler_cls)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)

    server.daemon_threads = True
    port = int(server.server_address[1])

    thread = threading.Thread(target=server.serve_forever, name="DriveGuardHTTP", daemon=True)
    thread.start()
    return server, port


def wait_for_port(port: int, timeout_sec: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                return True
        except OSError:
            time.sleep(0.05)
    return False


def main() -> None:
    if os.name == "nt":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_USER_MODEL_ID)
        except Exception:
            pass

    mutex = acquire_single_instance_mutex()
    if mutex == -1:
        show_message_box(
            "DriveGuard",
            "Ứng dụng DriveGuard đang chạy.\nVui lòng kiểm tra trên thanh tác vụ (Taskbar).",
            0x40,
        )
        return

    app_dir = get_app_dir()
    web_root = get_web_root()
    ext_config = load_external_config(app_dir)
    icon_path = get_icon_path(app_dir)
    storage_dir = get_data_dir(app_dir)
    server: ThreadingHTTPServer | None = None

    try:
        remote_url = str(ext_config.get("remoteUrl", "")).strip()
        if remote_url.startswith("https://") or remote_url.startswith("http://"):
            target_url = remote_url
        else:
            if not (web_root / "index.html").exists():
                raise FileNotFoundError(
                    f"Không tìm thấy gói giao diện tại {web_root}. Hãy chạy npm run build trong frontend/ trước."
                )
            runtime_payload = {
                "supabaseUrl": ext_config.get("supabaseUrl", ""),
                "supabaseAnonKey": ext_config.get("supabaseAnonKey", ""),
                "vapidPublicKey": ext_config.get("vapidPublicKey", ""),
            }
            server, port = start_embedded_server(web_root, runtime_payload, DEFAULT_LOCAL_PORT)
            if not wait_for_port(port, timeout_sec=5.0):
                raise RuntimeError(f"Không thể khởi tạo máy chủ nội bộ tại cổng {port}.")
            target_url = f"http://127.0.0.1:{port}/"

        webview.create_window(
            title="DriveGuard — Giám sát Google Drive Trực tuyến",
            url=target_url,
            width=1280,
            height=820,
            min_size=(900, 620),
            background_color="#0F172A",
            resizable=True,
            text_select=True,
        )
        webview.start(
            debug=False,
            private_mode=False,
            storage_path=str(storage_dir),
            icon=icon_path,
        )
    except Exception as exc:
        show_message_box(
            "DriveGuard — Lỗi khởi động",
            f"Không thể khởi chạy ứng dụng DriveGuard:\n\n{exc}",
            0x10,
        )
    finally:
        if server is not None:
            try:
                server.shutdown()
                server.server_close()
            except Exception:
                pass
        release_mutex(mutex)


if __name__ == "__main__":
    main()
