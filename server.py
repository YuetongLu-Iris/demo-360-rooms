#!/usr/bin/env python3
import argparse
import json
import re
import socket
import time
from contextlib import contextmanager
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Condition, Lock
from urllib.parse import parse_qs, urlsplit


ROOT = Path(__file__).resolve().parent
POSE_TTL = 0.9
MAX_ROOMS = 64
EMPTY_SNAPSHOT = {"state": None, "pose": None, "seq": 0}
ROOM_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
SURFACES = ("index.html", "wall.html", "panel.html", "pool-left.html", "pool-right.html")


class Room:
    def __init__(self):
        self.condition = Condition()
        self.state = None
        self.pose = None
        self.pose_at = 0
        self.pose_revisions = {}
        self.seq = 0
        self.users = 0

    def snapshot(self):
        age = time.monotonic() - self.pose_at
        pose = {**self.pose, "ageMs": int(age * 1000)} if self.pose and age < POSE_TTL else None
        return {"state": self.state, "pose": pose, "seq": self.seq}

    def update(self, kind, payload, client_id):
        with self.condition:
            if kind == "state":
                if not self.state or (payload["version"], client_id) > (self.state["version"], self.state["origin"]):
                    self.state = {**payload, "origin": client_id}
                    self.seq += 1
                    self.condition.notify_all()
            else:
                revision = payload["revision"]
                if revision > self.pose_revisions.get(client_id, 0):
                    self.pose_revisions[client_id] = revision
                    snapshot = self.snapshot()
                    if not (payload.get("preview") and snapshot["pose"] and not snapshot["pose"].get("preview")):
                        self.pose = {**payload, "origin": client_id}
                        self.pose_at = time.monotonic()
                        self.seq += 1
                        self.condition.notify_all()
            return self.snapshot()


class DreamHomeServer(ThreadingHTTPServer):
    def __init__(self, address):
        super().__init__(address, Handler)
        self.rooms = {}
        self.rooms_lock = Lock()
        self.clock_epoch_ms = (time.time_ns() - time.monotonic_ns()) / 1_000_000

    def clock_ms(self):
        return round(self.clock_epoch_ms + time.monotonic_ns() / 1_000_000)

    def snapshot(self, name):
        with self.rooms_lock:
            room = self.rooms.get(name)
            if not room:
                return EMPTY_SNAPSHOT
            with room.condition:
                return room.snapshot()

    @contextmanager
    def use_room(self, name):
        with self.rooms_lock:
            room = self.rooms.get(name)
            if room is None:
                if len(self.rooms) >= MAX_ROOMS:
                    oldest_idle = next((key for key, value in self.rooms.items() if not value.users), None)
                    if oldest_idle is not None:
                        del self.rooms[oldest_idle]
                if len(self.rooms) < MAX_ROOMS:
                    room = self.rooms[name] = Room()
            if room is not None:
                room.users += 1
        try:
            yield room
        finally:
            if room is not None:
                with self.rooms_lock:
                    room.users -= 1
                    if not room.users and room.state is None and room.snapshot()["pose"] is None:
                        del self.rooms[name]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("X-Dream-Home-Sync", "sse")
        if self.command in ("GET", "HEAD") and not urlsplit(self.path).path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        if self.command == "POST" and str(code) == "200" and urlsplit(self.path).path == "/api/state":
            return
        super().log_request(code, size)

    def send_head(self):
        relative = Path(self.translate_path(self.path)).resolve()
        if not relative.is_relative_to(ROOT) or any(part.startswith(".") for part in relative.relative_to(ROOT).parts):
            self.send_error(HTTPStatus.NOT_FOUND)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(HTTPStatus.NOT_FOUND)
        return None

    def route(self):
        url = urlsplit(self.path)
        return url.path, parse_qs(url.query).get("room", ["default"])[0]

    def valid_room(self, name):
        if not ROOM_ID.fullmatch(name):
            self.send_error(HTTPStatus.BAD_REQUEST, "Invalid room ID")
            return False
        return True

    def json_response(self, value):
        data = json.dumps(value, separators=(",", ":")).encode()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Dream-Home-Time", str(self.server.clock_ms()))
        self.end_headers()
        self.wfile.write(data)

    def aura(self):
        """Aura's brain: understands a free spoken/typed answer and replies with one short line (Gemini, key from .gemini-key)."""
        try:
            body = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 8000)) or b"{}")
            key = (ROOT / ".gemini-key").read_text().strip()
        except Exception:
            return self.json_response({"pick": None, "line": ""})
        options = [o for o in body.get("options", []) if isinstance(o, dict)][:6]
        prompt = (
            "You are Aura, a warm, brief guide in an interactive Christmas installation where a visitor builds a cosy room of their taste. "
            f"You asked: {str(body.get('question', ''))[:200]!r}. Options: {json.dumps([{'id': o.get('id'), 'label': o.get('label')} for o in options])}. "
            f"The visitor said: {str(body.get('said', ''))[:300]!r}. "
            "Return JSON only: {\"pick\": the id of the option that best matches what they meant, or null if none fits, "
            "\"value\": the title/name they asked for if it is not an option (else null), "
            "\"line\": one short warm reaction under 12 words, English, no emoji}."
        )
        req = json.dumps({"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json", "temperature": 0.7, "maxOutputTokens": 800}}).encode()
        from urllib.request import Request, urlopen
        for model in ("gemini-flash-lite-latest", "gemini-flash-latest"):
            try:
                r = urlopen(Request(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", data=req,
                                    headers={"Content-Type": "application/json", "x-goog-api-key": key}), timeout=6)
                text = json.loads(r.read())["candidates"][0]["content"]["parts"][0]["text"]
                out = json.loads(text)
                ids = {o.get("id") for o in options}
                return self.json_response({"pick": out.get("pick") if out.get("pick") in ids else None,
                                           "value": str(out.get("value") or "")[:80] or None, "line": str(out.get("line") or "")[:120]})
            except Exception:
                continue
        return self.json_response({"pick": None, "line": ""})

    def do_GET(self):
        path, name = self.route()
        if path not in ("/api/state", "/api/events"):
            return super().do_GET()
        if not self.valid_room(name):
            return
        if path == "/api/state":
            self.json_response(self.server.snapshot(name))
        else:
            with self.server.use_room(name) as room:
                if room is None:
                    self.send_error(HTTPStatus.SERVICE_UNAVAILABLE, "All sync rooms are busy")
                else:
                    self.stream(room)

    def do_POST(self):
        path, name = self.route()
        if path == "/api/aura":
            return self.aura()
        if path != "/api/state":
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if self.headers.get_content_type() != "application/json":
            self.send_error(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, "Expected application/json")
            return
        origin = self.headers.get("Origin")
        if origin is not None:
            try:
                authority = urlsplit(origin).netloc
            except ValueError:
                authority = ""
            host = self.headers.get("Host", "")
            forwarded_host = self.headers.get("X-Forwarded-Host", "").partition(",")[0].strip()
            if not authority or authority.casefold() not in (host.casefold(), forwarded_host.casefold()):
                self.send_error(HTTPStatus.FORBIDDEN, "Origin must match Host or X-Forwarded-Host")
                return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32_768:
                raise ValueError()
            request = json.loads(self.rfile.read(length), parse_constant=lambda _: None)
            kind, payload, client_id = request["type"], request["payload"], request["clientId"]
            if not isinstance(client_id, str) or not ROOM_ID.fullmatch(client_id) or not isinstance(payload, dict):
                raise ValueError()
            if kind == "state":
                if type(payload["version"]) is not int or payload["version"] < 0 or not isinstance(payload["state"], dict):
                    raise ValueError()
            elif kind == "pose":
                if type(payload["revision"]) is not int or payload["revision"] < 1:
                    raise ValueError()
                if not all(type(payload[key]) in (int, float) for key in ("x", "z", "yaw")):
                    raise ValueError()
                if not all(isinstance(payload[key], str) for key in ("house", "room", "inputKey")):
                    raise ValueError()
            else:
                raise ValueError()
        except (KeyError, TypeError, ValueError):
            self.send_error(HTTPStatus.BAD_REQUEST, "Invalid sync payload")
            return
        if self.valid_room(name):
            with self.server.use_room(name) as room:
                if room is None:
                    self.send_error(HTTPStatus.SERVICE_UNAVAILABLE, "All sync rooms are busy")
                else:
                    self.json_response(room.update(kind, payload, client_id))

    def stream(self, room):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        sequence = -1
        try:
            while True:
                with room.condition:
                    changed = room.condition.wait_for(lambda: room.seq != sequence, timeout=15)
                    if changed:
                        snapshot = room.snapshot()
                        sequence = snapshot["seq"]
                message = f"data: {json.dumps(snapshot, separators=(',', ':'))}\n\n" if changed else ": ping\n\n"
                self.wfile.write(message.encode())
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 80))
            return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main():
    parser = argparse.ArgumentParser(description="Serve Dream Home and synchronize displays on your LAN.")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", default=8000, type=int)
    args = parser.parse_args()
    with DreamHomeServer((args.host, args.port)) as server:
        port = server.server_port
        print(f"Local preview: http://localhost:{port}/", flush=True)
        print("LAN surfaces (open the same room on each computer):", flush=True)
        for page in SURFACES:
            print(f"  http://{lan_ip() if args.host == '0.0.0.0' else args.host}:{port}/{page}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
