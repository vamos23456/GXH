import unittest

from app.services.noise import calculate_aircraft_noise, calculate_aircraft_noise_batch
from app.services.route_compute import build_route_samples


class AlgorithmOptimizationTests(unittest.TestCase):
    def test_noise_batch_consistency_with_single(self):
        source_noise = 110.0
        source_pos = {"lon": 113.26, "lat": 23.13, "alt": 1500.0}
        receivers = [
            {"lon": 113.261, "lat": 23.13, "alt": 0.0},
            {"lon": 113.262, "lat": 23.131, "alt": 0.0},
            {"lon": 113.263, "lat": 23.132, "alt": 0.0},
        ]
        options = {"temperature": 15, "humidity": 70, "frequency": 1000}

        batch = calculate_aircraft_noise_batch(source_noise, source_pos, receivers, options)
        for i, receiver in enumerate(receivers):
            single = calculate_aircraft_noise(source_noise, source_pos, receiver, options)
            self.assertAlmostEqual(batch[i], single, places=6)

    def test_route_compute_cache_metadata(self):
        route = [
            {"Lon": 113.26, "Lat": 23.13, "Alt": 1000},
            {"Lon": 113.30, "Lat": 23.20, "Alt": 1200},
            {"Lon": 113.38, "Lat": 23.24, "Alt": 1100},
        ]

        first = build_route_samples(route, speed_mps=250, turn_radius_m=3000, arc_segs=36)
        second = build_route_samples(route, speed_mps=250, turn_radius_m=3000, arc_segs=36)

        self.assertIn("meta", first)
        self.assertIn("routeHash", first["meta"])
        self.assertFalse(first["meta"]["cacheHit"])
        self.assertTrue(second["meta"]["cacheHit"])
        self.assertEqual(first["meta"]["routeHash"], second["meta"]["routeHash"])


if __name__ == "__main__":
    unittest.main()

