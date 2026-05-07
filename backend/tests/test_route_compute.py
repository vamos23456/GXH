from app.services.route_compute import build_route_samples


def test_build_route_samples_minimum() -> None:
    route = [
        {"Lon": 113.26, "Lat": 23.13, "Alt": 1000},
        {"Lon": 113.28, "Lat": 23.15, "Alt": 1200},
    ]
    result = build_route_samples(route, speed_mps=250)
    assert "samples" in result
    assert "meta" in result
    assert len(result["samples"]) >= 2
    assert result["totalDurationSec"] > 0


def test_build_route_samples_with_turn() -> None:
    route = [
        {"Lon": 113.26, "Lat": 23.13, "Alt": 1000},
        {"Lon": 113.30, "Lat": 23.20, "Alt": 1200},
        {"Lon": 113.38, "Lat": 23.24, "Alt": 1100},
    ]
    result = build_route_samples(route, speed_mps=250)
    assert len(result["samples"]) > 3
    first = result["samples"][0]
    last = result["samples"][-1]
    assert abs(first["lon"] - route[0]["Lon"]) < 0.2
    assert abs(last["lon"] - route[-1]["Lon"]) < 0.2
