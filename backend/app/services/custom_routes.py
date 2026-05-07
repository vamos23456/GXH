"""Custom route CRUD service backed by filesystem."""

from __future__ import annotations

import csv
import re
from datetime import datetime
from pathlib import Path
from typing import Dict, List

from app.services.io_utils import (
    atomic_write_json_with_retry,
    atomic_write_text_with_retry,
    file_lock,
    read_json_or_default,
)
from app.services.route_utils import calculate_route_stats, validate_route

DEFAULT_AIRPORTS_ROOT = (
    Path(__file__).resolve().parents[3] / "public" / "data" / "airports"
)


def _airports_root() -> Path:
    import os
    configured = os.getenv("CUSTOM_AIRPORTS_ROOT")
    return Path(configured) if configured else DEFAULT_AIRPORTS_ROOT


def _target_root(target_directory: str = "CUSTOM") -> Path:
    safe_dir = re.sub(r"[^A-Za-z0-9_-]", "", target_directory or "CUSTOM").upper()
    return _airports_root() / safe_dir


def _manifest_path(target_directory: str = "CUSTOM") -> Path:
    return _target_root(target_directory) / "manifest.json"


def _routes_path(target_directory: str = "CUSTOM") -> Path:
    return _target_root(target_directory) / "route"


def _ensure_target_dirs(target_directory: str = "CUSTOM") -> None:
    _target_root(target_directory).mkdir(parents=True, exist_ok=True)
    _routes_path(target_directory).mkdir(parents=True, exist_ok=True)


def generate_custom_route_file_name(route_name: str, timestamp: str = "") -> str:
    clean_name = re.sub(r"[^a-zA-Z0-9\u4e00-\u9fa5]", "_", route_name or "ROUTE")
    ts = timestamp or datetime.utcnow().strftime("%Y-%m-%dT%H-%M-%S-%f")
    return "CUSTOM_{0}_{1}.csv".format(clean_name, ts)


def convert_waypoints_to_csv(waypoints: List[Dict]) -> str:
    if not isinstance(waypoints, list) or len(waypoints) == 0:
        raise ValueError("航路点数据无效")

    out = ["Num,Id,Lat,Lon,Alt"]
    for index, waypoint in enumerate(waypoints):
        wp_id = waypoint.get("name") or waypoint.get("Id") or "航路点{0}".format(index + 1)
        lat = waypoint.get("Lat", waypoint.get("lat", ""))
        lon = waypoint.get("Lon", waypoint.get("lon", ""))
        alt = waypoint.get("Alt", waypoint.get("alt", 0))
        out.append("{0},{1},{2},{3},{4}".format(index, wp_id, lat, lon, alt))
    return "\n".join(out)


def parse_csv_to_waypoints(csv_content: str) -> List[Dict]:
    rows = list(csv.reader(csv_content.splitlines()))
    if len(rows) < 2:
        raise ValueError("CSV文件格式无效")

    headers = [header.strip().lower() for header in rows[0]]
    waypoints = []
    for values in rows[1:]:
        if len(values) < len(headers):
            continue
        waypoint: Dict = {}
        for i, header in enumerate(headers):
            value = values[i].strip()
            if header == "num":
                waypoint["Num"] = int(value) if value.isdigit() else 0
            elif header == "id":
                waypoint["Id"] = value
                waypoint["name"] = value
            elif header == "lat":
                waypoint["Lat"] = float(value)
            elif header == "lon":
                waypoint["Lon"] = float(value)
            elif header == "alt":
                waypoint["Alt"] = float(value) if value else 0.0

        if "Lat" in waypoint and "Lon" in waypoint:
            waypoints.append(waypoint)
    return waypoints


def load_custom_route_manifest(target_directory: str = "CUSTOM") -> List[Dict]:
    _ensure_target_dirs(target_directory)
    manifest_file = _manifest_path(target_directory)
    data = read_json_or_default(manifest_file, [])
    return data if isinstance(data, list) else []


def save_custom_route_manifest(manifest: List[Dict], target_directory: str = "CUSTOM") -> None:
    _ensure_target_dirs(target_directory)
    manifest_file = _manifest_path(target_directory)
    atomic_write_json_with_retry(manifest_file, manifest)


def save_custom_route(route: Dict, target_directory: str = "CUSTOM") -> Dict:
    validation = validate_route(route)
    if not validation.get("isValid"):
        raise ValueError("航线数据无效: {0}".format(", ".join(validation.get("errors", []))))

    _ensure_target_dirs(target_directory)
    file_name = generate_custom_route_file_name(route.get("name", "ROUTE"))
    csv_content = convert_waypoints_to_csv(route.get("waypoints", []))
    stats = calculate_route_stats(route.get("waypoints", []))

    route_file = _routes_path(target_directory) / file_name
    lock_path = _manifest_path(target_directory).with_suffix(".lock")

    with file_lock(lock_path):
        atomic_write_text_with_retry(route_file, csv_content, encoding="utf-8")
        manifest = load_custom_route_manifest(target_directory)
        new_entry = {
            "key": len(manifest),
            "name": file_name,
            "displayName": route.get("name", file_name),
            "description": route.get("description", ""),
            "createdAt": datetime.utcnow().isoformat() + "Z",
            "waypoints": len(route.get("waypoints", [])),
            "distance": stats.get("totalDistance", 0),
            "estimatedTime": stats.get("estimatedTime", 0),
            "targetDirectory": target_directory,
        }
        manifest.append(new_entry)
        save_custom_route_manifest(manifest, target_directory)

    return {
        "success": True,
        "fileName": file_name,
        "filePath": "/data/airports/{0}/route/{1}".format(target_directory, file_name),
        "stats": stats,
        "targetDirectory": target_directory,
    }


def load_custom_route_file(file_name: str, target_directory: str = "CUSTOM") -> List[Dict]:
    if "/" in file_name or "\\" in file_name:
        raise ValueError("非法文件名")
    route_file = _routes_path(target_directory) / file_name
    if not route_file.exists():
        raise FileNotFoundError("航线文件不存在")
    return parse_csv_to_waypoints(route_file.read_text(encoding="utf-8"))


def delete_custom_route(file_name: str, target_directory: str = "CUSTOM") -> bool:
    if "/" in file_name or "\\" in file_name:
        raise ValueError("非法文件名")
    route_file = _routes_path(target_directory) / file_name
    lock_path = _manifest_path(target_directory).with_suffix(".lock")
    with file_lock(lock_path):
        if route_file.exists():
            route_file.unlink()
        manifest = load_custom_route_manifest(target_directory)
        filtered = [item for item in manifest if item.get("name") != file_name]
        for index, item in enumerate(filtered):
            item["key"] = index
        save_custom_route_manifest(filtered, target_directory)
    return True


def get_custom_routes_stats(target_directory: str = "CUSTOM") -> Dict:
    manifest = load_custom_route_manifest(target_directory)
    return {
        "totalRoutes": len(manifest),
        "totalWaypoints": sum(int(item.get("waypoints", 0)) for item in manifest),
        "totalDistance": sum(float(item.get("distance", 0)) for item in manifest),
        "totalTime": sum(float(item.get("estimatedTime", 0)) for item in manifest),
    }
