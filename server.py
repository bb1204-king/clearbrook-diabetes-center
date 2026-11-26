"""Clearbrook 糖尿病中心信息管理系统 · 本地服务器。

运行:
    py server.py
然后访问 http://127.0.0.1:8000
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import posixpath
import sys
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from api import Api, ApiError, Response
from db import init_db

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
MAX_BODY = 1_000_000

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        "script-src 'self'; connect-src 'self'; font-src 'self'; base-uri 'none'; "
        "form-action 'self'; frame-ancestors 'none'"
    ),
}


class Handler(BaseHTTPRequestHandler):
    server_version = "ClearbrookCDC/1.0"
    sys_version = ""
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        # 只记录 API 请求，避免静态资源刷屏
        if str(args[0] if args else "").startswith("/api/"):
            super().log_message(format, *args)

    # ---------------------------------------------------------------- 工具
    def _send(self, status: int, body: bytes, content_type: str,
              extra_headers: dict[str, str] | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        if extra_headers:
            for key, value in extra_headers.items():
                self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _send_json(self, status: int, payload: dict, headers: dict[str, str] | None = None) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        merged = {"Cache-Control": "no-store"}
        if headers:
            merged.update(headers)
        self._send(status, body, "application/json; charset=utf-8", merged)

    def _send_error_json(self, status: int, message: str) -> None:
        self._send_json(status, {"error": {"message": message}})

    def _read_json_body(self) -> dict:
        length_header = self.headers.get("Content-Length")
        if not length_header:
            return {}
        try:
            length = int(length_header)
        except ValueError:
            raise ApiError(400, "请求长度无效")
        if length < 0 or length > MAX_BODY:
            raise ApiError(413, "请求内容过大")
        raw = self.rfile.read(length)
        if not raw:
            return {}
        content_type = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if content_type != "application/json":
            raise ApiError(415, "请求必须使用 application/json")
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(400, "请求 JSON 格式不正确")
        if not isinstance(data, dict):
            raise ApiError(400, "请求体应为 JSON 对象")
        return data

    def _origin_allowed(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        try:
            parsed = urlsplit(origin)
        except ValueError:
            return False
        host = self.headers.get("Host", "")
        return parsed.netloc == host

    def _api(self, method: str) -> None:
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if method in ("POST", "PUT", "PATCH", "DELETE") and not self._origin_allowed():
            self._send_error_json(403, "跨站请求被拒绝")
            return
        try:
            body = self._read_json_body() if method in ("POST", "PUT", "PATCH") else {}
        except ApiError as exc:
            self._send_json(exc.status, {"error": {"message": exc.message}})
            return
        api = Api()
        response: Response = api.handle(
            method, path, parsed.query, body, dict(self.headers.items())
        )
        self._send_json(response.status, response.payload, response.headers or None)

    # -------------------------------------------------------------- 静态文件
    def _serve_static(self) -> None:
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if path in ("", "/"):
            path = "/index.html"
        # 归一化，阻止 ../ 路径穿越
        safe_path = posixpath.normpath(path)
        if safe_path.startswith("..") or "\x00" in safe_path:
            self._send_error_json(400, "非法路径")
            return
        file_path = (STATIC_DIR / safe_path.lstrip("/")).resolve()
        try:
            file_path.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self._send_error_json(403, "禁止访问")
            return
        if not file_path.is_file():
            self._send_error_json(404, "文件不存在")
            return
        mime, _ = mimetypes.guess_type(str(file_path))
        if file_path.suffix == ".js":
            mime = "text/javascript"
        elif file_path.suffix == ".css":
            mime = "text/css"
        elif file_path.suffix == ".html":
            mime = "text/html"
        mime = (mime or "application/octet-stream")
        if mime.startswith("text/") or mime in ("application/javascript", "image/svg+xml"):
            mime = f"{mime}; charset=utf-8"
        try:
            body = file_path.read_bytes()
        except OSError:
            self._send_error_json(500, "读取文件失败")
            return
        self._send(
            HTTPStatus.OK, body, mime,
            {"Cache-Control": "no-cache"},
        )

    # ---------------------------------------------------------------- 方法
    def do_GET(self) -> None:
        if urlsplit(self.path).path.startswith("/api/"):
            self._api("GET")
        else:
            self._serve_static()

    def do_HEAD(self) -> None:
        if urlsplit(self.path).path.startswith("/api/"):
            self._send_error_json(405, "不支持 HEAD")
        else:
            self._serve_static()

    def do_POST(self) -> None:
        self._api("POST")

    def do_PUT(self) -> None:
        self._api("PUT")

    def do_PATCH(self) -> None:
        self._api("PATCH")

    def do_DELETE(self) -> None:
        self._api("DELETE")

    def do_OPTIONS(self) -> None:
        self._send_error_json(405, "不支持跨域请求")


def main() -> None:
    parser = argparse.ArgumentParser(description="Clearbrook CDC 信息管理系统")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址（默认仅本机）")
    parser.add_argument("--port", type=int, default=8000, help="端口（默认 8000）")
    parser.add_argument("--reset-demo", action="store_true", help="重置演示数据库")
    args = parser.parse_args()

    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")

    seeded = init_db(force=args.reset_demo)
    if seeded:
        print("Demo database seeded.")

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    server.daemon_threads = True
    print(f"Clearbrook CDC is running at http://{args.host}:{args.port}")
    print("Demo logins: admin / reception / cde01 / patient01 — password: demo1234")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
