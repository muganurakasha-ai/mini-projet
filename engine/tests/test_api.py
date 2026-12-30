from __future__ import annotations

import json
import threading
import unittest
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from parkwise_engine.main import create_server


class EngineHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = create_server("127.0.0.1", 0)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        host, port = cls.server.server_address
        cls.base_url = f"http://{host}:{port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def request_json(self, path, payload=None):
        data = None if payload is None else json.dumps(payload).encode("utf-8")
        request = Request(
            self.base_url + path,
            data=data,
            headers={"Content-Type": "application/json"},
            method="GET" if payload is None else "POST",
        )
        try:
            with urlopen(request, timeout=3) as response:
                return response.status, json.loads(response.read().decode("utf-8"))
        except HTTPError as response:
            return response.code, json.loads(response.read().decode("utf-8"))

    def valid_request(self):
        now = datetime.now(timezone.utc)
        return {
            "now": now.isoformat(),
            "user": {"userId": 12, "role": "STUDENT", "accountStatus": "ACTIVE"},
            "vehicle": {
                "vehicleId": 3,
                "userId": 12,
                "vehicleType": "TWO_WHEELER",
                "permitStatus": "ACTIVE",
                "permitValidUntil": (now.date() + timedelta(days=60)).isoformat(),
            },
            "zone": {"isActive": True, "allowedRoles": ["STUDENT"]},
            "slot": {
                "slotId": 7,
                "vehicleType": "TWO_WHEELER",
                "operationalStatus": "AVAILABLE",
                "isEvCharging": False,
            },
            "reservation": {
                "startTime": (now + timedelta(hours=2)).isoformat(),
                "endTime": (now + timedelta(hours=3)).isoformat(),
            },
            "rules": {},
            "existingReservations": [],
            "unpaidFineTotal": 0,
            "dailyBookingCount": 0,
        }

    def test_health_endpoint_reports_ten_rules(self):
        status, payload = self.request_json("/health")
        self.assertEqual(status, 200)
        self.assertEqual(payload["rules"], 10)
        self.assertEqual(payload["status"], "ok")

    def test_evaluate_endpoint_returns_complete_rule_register(self):
        status, payload = self.request_json("/evaluate", self.valid_request())
        self.assertEqual(status, 200)
        self.assertTrue(payload["eligible"])
        self.assertEqual(payload["checked"], 10)
        self.assertEqual(len(payload["rules"]), 10)

    def test_rank_endpoint_returns_ordered_recommendations(self):
        status, payload = self.request_json("/rank", {"slots": [
            {"slotId": 1, "slotNumber": "N-01", "hourlyRate": 0, "distanceMeters": 45},
            {"slotId": 2, "slotNumber": "N-02", "hourlyRate": 25, "distanceMeters": 120},
        ], "preferences": {}})
        self.assertEqual(status, 200)
        self.assertEqual(payload["items"][0]["slotId"], 1)
        self.assertEqual(payload["items"][0]["recommendationRank"], 1)
        self.assertTrue(payload["items"][0]["recommendationReasons"])

    def test_invalid_json_object_shape_is_rejected(self):
        request = Request(
            self.base_url + "/evaluate",
            data=b"[]",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with self.assertRaises(HTTPError) as error:
            urlopen(request, timeout=3)
        self.assertEqual(error.exception.code, 400)


if __name__ == "__main__":
    unittest.main()
