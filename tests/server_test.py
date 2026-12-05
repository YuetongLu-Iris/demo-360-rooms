import json
import threading
import unittest
from urllib.request import Request, urlopen

from server import DreamHomeServer


class SyncServerTests(unittest.TestCase):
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
