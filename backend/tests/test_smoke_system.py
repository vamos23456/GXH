import os
import tempfile
import unittest

from fastapi.testclient import TestClient

from app.main import app


class SmokeSystemTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        os.environ["CUSTOM_AIRPORTS_ROOT"] = os.path.join(self.temp_dir.name, "airports")
        os.environ["FLIGHTS_ROOT"] = os.path.join(self.temp_dir.name, "flight")
        self.client = TestClient(app)

    def tearDown(self):
        os.environ.pop("CUSTOM_AIRPORTS_ROOT", None)
        os.environ.pop("FLIGHTS_ROOT", None)
        self.temp_dir.cleanup()

    def test_health_and_metrics(self):
        r1 = self.client.get("/health")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json().get("status"), "ok")

        r2 = self.client.get("/metrics")
        self.assertEqual(r2.status_code, 200)
        body = r2.json()
        self.assertIn("requests", body)
        self.assertIn("latencies", body)

    def test_core_algorithm_endpoints_smoke(self):
        route_stats = self.client.post(
            "/api/route/stats",
            json={
                "waypoints": [
                    {"Lon": 113.26, "Lat": 23.13, "Alt": 1000},
                    {"Lon": 113.27, "Lat": 23.15, "Alt": 1200},
                ]
            },
        )
        self.assertEqual(route_stats.status_code, 200)
        self.assertIn("totalDistance", route_stats.json())

        noise_batch = self.client.post(
            "/api/noise/calculate-batch",
            json={
                "sourceNoise": 110,
                "sourcePos": {"lon": 113.26, "lat": 23.13, "alt": 1500},
                "receiverPositions": [
                    {"lon": 113.261, "lat": 23.131, "alt": 0},
                    {"lon": 113.262, "lat": 23.132, "alt": 0},
                ],
                "options": {"temperature": 15, "humidity": 70, "frequency": 1000},
            },
        )
        self.assertEqual(noise_batch.status_code, 200)
        self.assertEqual(noise_batch.json().get("count"), 2)


if __name__ == "__main__":
    unittest.main()

