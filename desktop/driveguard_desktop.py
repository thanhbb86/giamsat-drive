"""
DriveGuard Desktop App (Windows .exe)
Bọc giao diện PWA DriveGuard trong cửa sổ WebView2 gốc của Windows (pywebview),
tự phục vụ frontend/dist cục bộ trên 127.0.0.1 và hỗ trợ nạp cấu hình động từ driveguard-config.json.
"""

from __future__ import annotations

import functools
import json
import mimetypes
import socket
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import webview


def get_app_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def get_web_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS")) / "web"
    return Path(__file__).resolve().parent.parent / "frontend" / "dist"


def load_external_config(app_dir: Path) -> dict[str, Any]:
    cfg_path = app_dir / "driveguard-config.json"
    if not cfg_path.exists():
        return {}
    try:
        return json.loads(cfg_path.read_text(encoding="utf-8-sig"))
    except Exception:
        return {}


class DriveGuardRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, directory: str, runtime_config: dict[str, Any], **kwargs: Any):
        self._runtime_config = runtime_config
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        # Tắt log HTTP nhiễu trên cửa sổ GUI Windows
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
    web_root: Path, runtime_config: dict[str, Any]
) -> tuple[ThreadingHTTPServer, int]:
    mimetypes.add_type("application/manifest+json", ".webmanifest")
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("image/svg+xml", ".svg")

    handler_cls = functools.partial(
        DriveGuardRequestHandler,
        directory=str(web_root),
        runtime_config=runtime_config,
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
    server.daemon_threads = True
    port = server.server_address[1]

    thread = threading.Thread(target=server.serve_forever, name="DriveGuardHTTP", daemon=True)
    thread.start()
    return server, port


def is_port_ready(port: int) -> bool:
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=1.5):
            return True
    except OSError:
        return False


def main() -> None:
    app_dir = get_app_dir()
    web_root = get_web_root()
    ext_config = load_external_config(app_dir)

    remote_url = str(ext_config.get("remoteUrl", "")).strip()
    server: ThreadingHTTPServer | None = None

    try:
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
            server, port = start_embedded_server(web_root, runtime_payload)
            is_port_ready(port)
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
        webview.start(debug=False)
    finally:
        if server is not None:
            try:
                server.shutdown()
                server.server_close()
            except Exception:
                pass


if __name__ == "__main__":
    main()
