import os
import tempfile
import unittest

from fastapi.testclient import TestClient

from app.main import app


class IntegrationApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.airports_root = os.path.join(self.temp_dir.name, "airports")
        self.flights_root = os.path.join(self.temp_dir.name, "flight")
        os.environ["CUSTOM_AIRPORTS_ROOT"] = self.airports_root
        os.environ["FLIGHTS_ROOT"] = self.flights_root
        self.client = TestClient(app)

    def tearDown(self):
        os.environ.pop("CUSTOM_AIRPORTS_ROOT", None)
        os.environ.pop("FLIGHTS_ROOT", None)
        self.temp_dir.cleanup()

    def test_custom_route_chain_create_list_get_delete(self):
        route_payload = {
            "route": {
                "name": "INT_ROUTE_001",
                "description": "integration route",
                "waypoints": [
                    {"name": "A", "Lon": 113.26, "Lat": 23.13, "Alt": 1000},
                    {"name": "B", "Lon": 113.27, "Lat": 23.15, "Alt": 1200},
                ],
            },
            "targetDirectory": "CUSTOM",
        }

        create_resp = self.client.post("/api/custom-routes", json=route_payload)
        self.assertEqual(create_resp.status_code, 200)
        create_data = create_resp.json()
        self.assertTrue(create_data.get("success"))
        file_name = create_data.get("fileName")
        self.assertTrue(file_name.endswith(".csv"))

        list_resp = self.client.get("/api/custom-routes?targetDirectory=CUSTOM")
        self.assertEqual(list_resp.status_code, 200)
        routes = list_resp.json().get("routes", [])
        self.assertEqual(len(routes), 1)
        self.assertEqual(routes[0].get("name"), file_name)

        get_resp = self.client.get(f"/api/custom-routes/{file_name}?targetDirectory=CUSTOM")
        self.assertEqual(get_resp.status_code, 200)
        waypoints = get_resp.json().get("waypoints", [])
        self.assertEqual(len(waypoints), 2)
        self.assertIn("Lon", waypoints[0])

        delete_resp = self.client.delete(f"/api/custom-routes/{file_name}?targetDirectory=CUSTOM")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertTrue(delete_resp.json().get("success"))

        list_after = self.client.get("/api/custom-routes?targetDirectory=CUSTOM")
        self.assertEqual(list_after.status_code, 200)
        self.assertEqual(list_after.json().get("routes", []), [])

    def test_flight_chain_create_list_delete(self):
        flight_payload = {
            "flight": {
                "name": "CZ999",
                "airport": "hkg",
                "route": "HKG_ABBEY_RNP_Z_RWY_07R_APPROACH",
                "startTime": "2026-02-15T12:00:00Z",
                "createdAt": "2026-02-15T11:00:00Z",
                "status": "active",
            }
        }

        create_resp = self.client.post("/api/flights", json=flight_payload)
        self.assertEqual(create_resp.status_code, 200)
        create_data = create_resp.json()
        self.assertTrue(create_data.get("success"))
        file_name = create_data.get("fileName")
        self.assertEqual(file_name, "cz999.json")

        list_resp = self.client.get("/api/flights")
        self.assertEqual(list_resp.status_code, 200)
        flights = list_resp.json().get("flights", [])
        self.assertEqual(len(flights), 1)
        self.assertEqual(flights[0].get("name"), "CZ999")
        self.assertEqual(flights[0].get("fileName"), "cz999.json")

        delete_resp = self.client.delete("/api/flights/cz999.json")
        self.assertEqual(delete_resp.status_code, 200)
        self.assertTrue(delete_resp.json().get("success"))

        list_after = self.client.get("/api/flights")
        self.assertEqual(list_after.status_code, 200)
        self.assertEqual(list_after.json().get("flights", []), [])


if __name__ == "__main__":
    unittest.main()

