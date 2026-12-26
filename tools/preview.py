#!/usr/bin/env python3
"""Preview the site under /satsuki-no-project/ like GitHub Pages does."""

from __future__ import annotations

import argparse
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent.parent


def site_base_path() -> str:
    text = (ROOT / "data" / "site.js").read_text(encoding="utf-8")
    match = re.search(r'"basePath"\s*:\s*"([^"]+)"', text)
    return (match.group(1) if match else "/satsuki-no-project").rstrip("/")


def make_handler(base_path: str):
    class PreviewHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def do_GET(self):
            parsed = urlsplit(self.path)
            if parsed.path in ("", "/"):
                self.send_response(302)
                self.send_header("Location", base_path + "/")
                self.end_headers()
                return
            if parsed.path == base_path:
                self.send_response(301)
                self.send_header("Location", base_path + "/")
                self.end_headers()
                return
            prefix = base_path + "/"
            if not parsed.path.startswith(prefix):
                self.send_error(404, "Not found")
                return
            relative = parsed.path[len(base_path):]
            filesystem_path = (ROOT / unquote(relative).lstrip("/")).resolve()
            try:
                filesystem_path.relative_to(ROOT.resolve())
            except ValueError:
                self.send_error(403, "Forbidden")
                return
            if filesystem_path.is_dir() and not relative.endswith("/"):
                self.send_response(301)
                self.send_header("Location", base_path + relative + "/")
                self.end_headers()
                return
            self.path = relative + ("?" + parsed.query if parsed.query else "")
            return super().do_GET()

        def send_error(self, code, message=None, explain=None):
            if code == 404:
                body = (ROOT / "404.html").read_bytes()
                self.send_response(404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)
                return
            return super().send_error(code, message, explain)

    return PreviewHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="Local preview server for 皐月ノPROJECT")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    base_path = site_base_path()
    server = ThreadingHTTPServer((args.host, args.port), make_handler(base_path))
    print(f"Local preview: http://{args.host}:{args.port}{base_path}/")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nPreview stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
