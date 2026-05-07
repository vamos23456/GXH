"""Route utility logic ported from src/util/RouteUtils.js."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional


def _to_number(value: Any) -> Optional[float]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(number):
        return None
    return number


def validate_coordinates(longitude: Any, latitude: Any) -> Dict:
    errors: List[str] = []
    lon = _to_number(longitude)
    lat = _to_number(latitude)

    if lon is None:
        errors.append("经度必须是有效数字")
    elif lon < -180 or lon > 180:
        errors.append("经度必须在-180到180之间")

    if lat is None:
        errors.append("纬度必须是有效数字")
    elif lat < -90 or lat > 90:
        errors.append("纬度必须在-90到90之间")

    return {"isValid": len(errors) == 0, "errors": errors}


def validate_altitude(altitude: Any) -> Dict:
    errors: List[str] = []
    alt = _to_number(altitude)
    if alt is None:
        errors.append("高度必须是有效数字")
    elif alt < 0:
        errors.append("高度不能为负数")
    elif alt > 50000:
        errors.append("高度不能超过50000米")
    return {"isValid": len(errors) == 0, "errors": errors}


def _value_with_aliases(obj: Dict[str, Any], *keys: str, default: Any = None) -> Any:
    for key in keys:
        if key in obj:
            return obj[key]
    return default


def validate_waypoint(waypoint: Any) -> Dict:
    if not isinstance(waypoint, dict):
        return {"isValid": False, "errors": ["航路点数据格式错误"]}

    errors: List[str] = []
    name = waypoint.get("name") or waypoint.get("Id")
    if not isinstance(name, str) or not name.strip():
        errors.append("航路点名称不能为空")

    lon = _value_with_aliases(waypoint, "Lon", "lon")
    lat = _value_with_aliases(waypoint, "Lat", "lat")
    alt = _value_with_aliases(waypoint, "Alt", "alt", default=0)

    coord_validation = validate_coordinates(lon, lat)
    if not coord_validation["isValid"]:
        errors.extend(coord_validation["errors"])

    alt_validation = validate_altitude(alt)
    if not alt_validation["isValid"]:
        errors.extend(alt_validation["errors"])

    return {"isValid": len(errors) == 0, "errors": errors}


def validate_route(route: Any) -> Dict:
    if not isinstance(route, dict):
        return {"isValid": False, "errors": ["航线数据格式错误"]}

    errors: List[str] = []
    name = route.get("name")
    if not isinstance(name, str) or not name.strip():
        errors.append("航线名称不能为空")

    waypoints = route.get("waypoints")
    if not isinstance(waypoints, list):
        errors.append("航路点数据格式错误")
    elif len(waypoints) < 2:
        errors.append("航线至少需要2个航路点")
    else:
        for index, waypoint in enumerate(waypoints):
            waypoint_validation = validate_waypoint(waypoint)
            if not waypoint_validation["isValid"]:
                errors.append(f"航路点{index + 1}: {', '.join(waypoint_validation['errors'])}")

    return {"isValid": len(errors) == 0, "errors": errors}


def _to_radians(degrees: float) -> float:
    return degrees * (math.pi / 180.0)


def calculate_distance(point1: Dict, point2: Dict) -> float:
    r = 6371.0
    lat1 = _to_number(_value_with_aliases(point1, "Lat", "lat"))
    lon1 = _to_number(_value_with_aliases(point1, "Lon", "lon"))
    lat2 = _to_number(_value_with_aliases(point2, "Lat", "lat"))
    lon2 = _to_number(_value_with_aliases(point2, "Lon", "lon"))
    if None in (lat1, lon1, lat2, lon2):
        return 0.0

    d_lat = _to_radians(lat2 - lat1)
    d_lon = _to_radians(lon2 - lon1)
    a = math.sin(d_lat / 2) ** 2 + math.cos(_to_radians(lat1)) * math.cos(
        _to_radians(lat2)
    ) * math.sin(d_lon / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return r * c


def calculate_total_distance(waypoints: List[Dict]) -> float:
    if not isinstance(waypoints, list) or len(waypoints) < 2:
        return 0.0
    total = 0.0
    for i in range(len(waypoints) - 1):
        total += calculate_distance(waypoints[i], waypoints[i + 1])
    return total


def estimate_flight_time(distance: float, average_speed: float = 250.0) -> float:
    return distance / average_speed


def calculate_route_stats(waypoints: List[Dict]) -> Dict:
    if not isinstance(waypoints, list) or len(waypoints) < 2:
        return {
            "totalDistance": 0,
            "estimatedTime": 0,
            "waypointCount": len(waypoints) if isinstance(waypoints, list) else 0,
            "averageAltitude": 0,
            "maxAltitude": 0,
            "minAltitude": 0,
        }

    total_distance = calculate_total_distance(waypoints)
    estimated_time = estimate_flight_time(total_distance)
    altitudes: List[float] = []
    for waypoint in waypoints:
        alt = _to_number(_value_with_aliases(waypoint, "Alt", "alt", default=0))
        altitudes.append(alt if alt is not None else 0.0)

    max_altitude = max(altitudes)
    min_altitude = min(altitudes)
    average_altitude = sum(altitudes) / len(altitudes)

    return {
        "totalDistance": round(total_distance, 2),
        "estimatedTime": round(estimated_time, 2),
        "waypointCount": len(waypoints),
        "averageAltitude": round(average_altitude),
        "maxAltitude": max_altitude,
        "minAltitude": min_altitude,
    }


def calculate_route_bounds(waypoints: List[Dict]) -> Optional[Dict]:
    if not isinstance(waypoints, list) or len(waypoints) == 0:
        return None

    first_lon = _to_number(_value_with_aliases(waypoints[0], "Lon", "lon"))
    first_lat = _to_number(_value_with_aliases(waypoints[0], "Lat", "lat"))
    if first_lon is None or first_lat is None:
        return None

    min_lon = max_lon = first_lon
    min_lat = max_lat = first_lat
    for waypoint in waypoints:
        lon = _to_number(_value_with_aliases(waypoint, "Lon", "lon"))
        lat = _to_number(_value_with_aliases(waypoint, "Lat", "lat"))
        if lon is None or lat is None:
            continue
        min_lon = min(min_lon, lon)
        max_lon = max(max_lon, lon)
        min_lat = min(min_lat, lat)
        max_lat = max(max_lat, lat)

    return {
        "minLon": min_lon,
        "maxLon": max_lon,
        "minLat": min_lat,
        "maxLat": max_lat,
        "center": {"lon": (min_lon + max_lon) / 2, "lat": (min_lat + max_lat) / 2},
    }


def format_coordinate(coordinate: float, coord_type: str) -> str:
    abs_value = abs(coordinate)
    degrees = math.floor(abs_value)
    minutes = math.floor((abs_value - degrees) * 60)
    seconds = ((abs_value - degrees) * 60 - minutes) * 60

    if coord_type == "lon":
        direction = "E" if coordinate >= 0 else "W"
    else:
        direction = "N" if coordinate >= 0 else "S"

    return f'{degrees}°{minutes}\'{seconds:.2f}"{direction}'
