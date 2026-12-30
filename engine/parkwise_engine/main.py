"""ParkWise JSON API implemented with Python's standard library only.

This deliberately avoids FastAPI, Pydantic, Uvicorn and compiled extensions so
that the eligibility service can run on Windows systems with strict
Application Control policies.
"""
from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import urlparse

from .ranking import rank_slots
from .rules import evaluate_reservation

SERVICE_VERSION = "4.4.0"
_ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4000",
    "http://127.0.0.1:4000",
}
_MAX_BODY_BYTES = 2 * 1024 * 1024


class ParkWiseRequestHandler(BaseHTTPRequestHandler):
    server_version = "ParkWiseEngine/4.3"

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin in _ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        raw_length = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_length)
        except ValueError as exc:
            raise ValueError("Invalid Content-Length header.") from exc
        if length < 0 or length > _MAX_BODY_BYTES:
            raise ValueError("Request body is too large or has an invalid length.")
        raw_body = self.rfile.read(length) if length else b"{}"
        try:
            value = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("Request body must contain valid UTF-8 JSON.") from exc
        if not isinstance(value, dict):
            raise ValueError("Request body must be a JSON object.")
        return value

    def do_OPTIONS(self) -> None:  # noqa: N802 - stdlib handler method name
        self.send_response(204)
        self._cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802 - stdlib handler method name
        path = urlparse(self.path).path.rstrip("/") or "/"
        if path in {"/", "/health"}:
            self._send_json(200, {
                "status": "ok",
                "service": "parkwise-eligibility-engine",
                "version": SERVICE_VERSION,
                "rules": 10,
                "runtimeDependencies": "Python standard library only",
            })
            return
        self._send_json(404, {"error": "Not found", "path": path})

    def do_POST(self) -> None:  # noqa: N802 - stdlib handler method name
        path = urlparse(self.path).path.rstrip("/")
        try:
            payload = self._read_json()
            if path == "/evaluate":
                result = evaluate_reservation(payload)
                self._send_json(200, result)
                return
            if path == "/rank":
                slots = payload.get("slots", [])
                preferences = payload.get("preferences", {})
                if not isinstance(slots, list):
                    raise ValueError("'slots' must be a JSON array.")
                if not isinstance(preferences, dict):
                    raise ValueError("'preferences' must be a JSON object.")
                self._send_json(200, {"items": rank_slots(slots, preferences)})
                return
            self._send_json(404, {"error": "Not found", "path": path})
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:  # keep server alive; details remain in local console
            print(f"[ParkWise Engine] Request failed: {type(exc).__name__}: {exc}")
            self._send_json(500, {"error": "The eligibility engine could not process this request."})

    def log_message(self, format_string: str, *args: Any) -> None:
        print(f"[ParkWise Engine] {self.address_string()} - {format_string % args}")


class ParkWiseHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def create_server(host: str = "127.0.0.1", port: int = 5001) -> ParkWiseHTTPServer:
    return ParkWiseHTTPServer((host, port), ParkWiseRequestHandler)


def serve(host: str = "127.0.0.1", port: int = 5001) -> None:
    server = create_server(host, port)
    print(f"ParkWise eligibility engine listening on http://{host}:{port}")
    print("Runtime: Python standard library only (no FastAPI/Pydantic/native extensions)")
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print("\nStopping ParkWise eligibility engine...")
    finally:
        server.server_close()
