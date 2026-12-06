import json
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from server import DreamHomeServer


class SyncServerTests(unittest.TestCase):
    def test_static_files_revalidate_without_changing_api_cache_headers(self):
        with DreamHomeServer(("127.0.0.1", 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}"
            module = f"{base}/js/tastes.js"
            try:
                with urlopen(module, timeout=3) as response:
                    self.assertEqual(response.headers.get_all("Cache-Control"), ["no-cache"])
                    modified = response.headers["Last-Modified"]
                with urlopen(Request(module, method="HEAD"), timeout=3) as response:
                    self.assertEqual(response.headers.get_all("Cache-Control"), ["no-cache"])
                with self.assertRaises(HTTPError) as cached:
                    urlopen(Request(module, headers={"If-Modified-Since": modified}), timeout=3)
                with cached.exception as response:
                    self.assertEqual(response.code, 304)
                    self.assertEqual(response.headers.get_all("Cache-Control"), ["no-cache"])
                with urlopen(f"{base}/api/state", timeout=3) as response:
                    self.assertEqual(response.headers.get_all("Cache-Control"), ["no-store"])
                with urlopen(f"{base}/api/events", timeout=3) as response:
                    self.assertEqual(response.headers.get_all("Cache-Control"), ["no-cache, no-transform"])
            finally:
                server.shutdown()
                thread.join(timeout=3)

    def test_room_lookups_do_not_allocate_and_only_idle_rooms_are_evicted(self):
        with patch("server.MAX_ROOMS", 3), DreamHomeServer(("127.0.0.1", 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}/api"
            empty = {"state": None, "pose": None, "seq": 0}

            def get(name):
                with urlopen(f"{base}/state?room={name}", timeout=3) as response:
                    self.assertLess(abs(int(response.headers["X-Dream-Home-Time"]) - server.clock_ms()), 1000)
                    return json.load(response)

            def post(name):
                request = Request(f"{base}/state?room={name}", data=json.dumps({
                    "type": "state", "payload": {"version": 1, "state": {"room": name}}, "clientId": "panel",
                }).encode(), headers={"Content-Type": "application/json"})
                with urlopen(request, timeout=3) as response:
                    return json.load(response)

            try:
                for index in range(8):
                    self.assertEqual(get(f"missing-{index}"), empty)
                self.assertEqual(server.rooms, {})
                with server.use_room("empty"):
                    self.assertEqual(len(server.rooms), 1)
                self.assertEqual(server.rooms, {})
                with urlopen(f"{base}/events?room=active", timeout=3) as subscriber:
                    self.assertTrue(subscriber.readline().startswith(b"data: "))
                    for name in ("old", "new", "latest"):
                        post(name)
                        self.assertLessEqual(len(server.rooms), 3)
                    self.assertEqual(set(server.rooms), {"active", "new", "latest"})
                    self.assertEqual(get("old"), empty)
                    self.assertEqual(get("new")["state"]["state"]["room"], "new")
                    with server.use_room("new"), server.use_room("latest"):
                        with self.assertRaises(HTTPError) as busy:
                            post("overflow")
                        self.assertEqual(busy.exception.code, 503)
                        busy.exception.close()
                    self.assertEqual(len(server.rooms), 3)
            finally:
                server.shutdown()
                thread.join()

    def test_post_requires_json_and_matching_origin_when_present(self):
        with DreamHomeServer(("127.0.0.1", 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            origin = f"http://127.0.0.1:{server.server_port}"
            payload = json.dumps({
                "type": "state", "payload": {"version": 1, "state": {"room": "bedroom"}}, "clientId": "panel",
            }).encode()

            def post(content_type, source):
                return urlopen(Request(f"{origin}/api/state", data=payload, headers={
                    "Origin": source, "Content-Type": content_type,
                }), timeout=3)

            try:
                with self.assertRaises(HTTPError) as cross_origin:
                    post("application/json", "https://other.example")
                self.assertEqual(cross_origin.exception.code, 403)
                cross_origin.exception.close()
                with self.assertRaises(HTTPError) as non_json:
                    post("text/plain", origin)
                self.assertEqual(non_json.exception.code, 415)
                non_json.exception.close()
                with urlopen(f"{origin}/api/state", timeout=3) as response:
                    self.assertIsNone(json.load(response)["state"])
                with post("application/json; charset=UTF-8", origin) as response:
                    self.assertEqual(json.load(response)["state"]["state"]["room"], "bedroom")
            finally:
                server.shutdown()
                thread.join()

    def test_post_allows_first_forwarded_host_behind_proxy(self):
        with DreamHomeServer(("127.0.0.1", 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            url = f"http://127.0.0.1:{server.server_port}/api/state"

            def post(origin, forwarded_host, version):
                request = Request(url, data=json.dumps({
                    "type": "state", "payload": {"version": version, "state": {"room": "bedroom"}}, "clientId": "panel",
                }).encode(), headers={
                    "Content-Type": "application/json",
                    "Host": "127.0.0.1:8000",
                    "Origin": origin,
                    "X-Forwarded-Host": forwarded_host,
                })
                return urlopen(request, timeout=3)

            try:
                with post("https://public.example.com", "public.example.com", 1) as response:
                    self.assertEqual(response.status, 200)
                with post("https://public.example.com", "PUBLIC.EXAMPLE.COM , evil.example.com", 2) as response:
                    self.assertEqual(response.status, 200)
                with self.assertRaises(HTTPError) as mismatch:
                    post("https://evil.example.com", "public.example.com, evil.example.com", 3)
                self.assertEqual(mismatch.exception.code, 403)
                mismatch.exception.close()
                with urlopen(url, timeout=3) as response:
                    self.assertEqual(json.load(response)["state"]["version"], 2)
            finally:
                server.shutdown()
                thread.join()

    def test_sse_broadcast_late_join_room_isolation_and_ordering(self):
        with DreamHomeServer(("127.0.0.1", 0)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            base = f"http://127.0.0.1:{server.server_port}/api"

            def event(stream):
                line = stream.readline().decode()
                self.assertTrue(line.startswith("data: "), line)
                self.assertEqual(stream.readline(), b"\n")
                return json.loads(line[6:])

            def post(kind, payload, client):
                request = Request(
                    f"{base}/state?room=show",
                    data=json.dumps({"type": kind, "payload": payload, "clientId": client}).encode(),
                    headers={"Content-Type": "application/json"},
                )
                with urlopen(request, timeout=3) as response:
                    return json.load(response)

            try:
                with (
                    urlopen(f"{base}/events?room=show", timeout=3) as first,
                    urlopen(f"{base}/events?room=show", timeout=3) as second,
                ):
                    self.assertIsNone(event(first)["state"])
                    self.assertIsNone(event(second)["state"])
                    update = post("state", {"version": 2, "state": {"room": "bedroom"}}, "panel")
                    self.assertEqual(event(first), update)
                    self.assertEqual(event(second), update)
                    with urlopen(f"{base}/events?room=show", timeout=3) as late:
                        self.assertEqual(event(late), update)
                    with urlopen(f"{base}/state?room=other", timeout=3) as other:
                        self.assertEqual(json.load(other), {"state": None, "pose": None, "seq": 0})
                    self.assertEqual(post("state", {"version": 1, "state": {"room": "living"}}, "other-panel"), update)
                    pose = {"revision": 2, "house": "condo", "room": "bedroom", "inputKey": "test", "x": 1, "z": 2, "yaw": .31}
                    sent = post("pose", pose, "room-wall")
                    for stream in (first, second):
                        received = event(stream)
                        self.assertEqual(received["seq"], sent["seq"])
                        self.assertEqual(received["pose"]["yaw"], pose["yaw"])
                    rejected = post("pose", {**pose, "revision": 1, "yaw": 0}, "room-wall")
                    self.assertEqual(rejected["seq"], sent["seq"])
                    self.assertEqual(rejected["pose"]["yaw"], pose["yaw"])
            finally:
                server.shutdown()
                thread.join()
