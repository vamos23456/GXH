from app.services.route_utils import (
    calculate_route_bounds,
    calculate_route_stats,
    format_coordinate,
    validate_route,
)


def test_validate_route_ok() -> None:
    route = {
        "name": "Test Route",
        "waypoints": [
            {"name": "A", "Lon": 113.26, "Lat": 23.13, "Alt": 1000},
            {"name": "B", "Lon": 113.27, "Lat": 23.15, "Alt": 1200},
        ],
    }
    result = validate_route(route)
    assert result["isValid"] is True
    assert result["errors"] == []


def test_validate_route_requires_two_waypoints() -> None:
    route = {"name": "R", "waypoints": [{"name": "A", "Lon": 1, "Lat": 2}]}
    result = validate_route(route)
    assert result["isValid"] is False
    assert "航线至少需要2个航路点" in result["errors"]


def test_calculate_route_stats() -> None:
    waypoints = [
        {"name": "A", "Lon": 113.26, "Lat": 23.13, "Alt": 1000},
        {"name": "B", "Lon": 113.27, "Lat": 23.15, "Alt": 1200},
        {"name": "C", "Lon": 113.28, "Lat": 23.16, "Alt": 900},
    ]
    stats = calculate_route_stats(waypoints)
    assert stats["waypointCount"] == 3
    assert stats["totalDistance"] > 0
    assert stats["maxAltitude"] == 1200
    assert stats["minAltitude"] == 900


def test_calculate_route_bounds() -> None:
    waypoints = [
        {"Lon": 113.20, "Lat": 23.10},
        {"Lon": 113.40, "Lat": 23.30},
    ]
    bounds = calculate_route_bounds(waypoints)
    assert bounds is not None
    assert bounds["minLon"] == 113.20
    assert bounds["maxLat"] == 23.30


def test_format_coordinate() -> None:
    out = format_coordinate(113.26, "lon")
    assert out.endswith("E")

