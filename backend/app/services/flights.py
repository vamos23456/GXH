"""Flight plan CRUD service backed by filesystem."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Dict, List

from app.services.io_utils import atomic_write_json_with_retry, file_lock, read_json_or_default

DEFAULT_FLIGHTS_ROOT = Path(__file__).resolve().parents[3] / "public" / "data" / "flight"


def _flights_root() -> Path:
    import os
    configured = os.getenv("FLIGHTS_ROOT")
    return Path(configured) if configured else DEFAULT_FLIGHTS_ROOT


def _manifest_path() -> Path:
    return _flights_root() / "manifest.json"


def _ensure_dirs() -> None:
    _flights_root().mkdir(parents=True, exist_ok=True)


def _normalize_file_name(name: str) -> str:
    return re.sub(r"[^a-z0-9_-]", "", name.lower()) + ".json"


def _load_manifest() -> List[Dict]:
    _ensure_dirs()
    data = read_json_or_default(_manifest_path(), [])
    return data if isinstance(data, list) else []


def _save_manifest(manifest: List[Dict]) -> None:
    _ensure_dirs()
    atomic_write_json_with_retry(_manifest_path(), manifest)


def list_flights() -> List[Dict]:
    manifest = _load_manifest()
    flights: List[Dict] = []
    for item in manifest:
        file_name = item.get("name")
        if not file_name:
            continue
        flight_file = _flights_root() / file_name
        if not flight_file.exists():
            continue
        try:
            with flight_file.open("r", encoding="utf-8") as fp:
                data = json.load(fp)
            if isinstance(data, dict):
                data["fileName"] = file_name
                flights.append(data)
        except Exception:
            continue
    return flights


def create_flight(flight: Dict) -> Dict:
    name = str(flight.get("name", "")).strip().upper()
    airport = str(flight.get("airport", "")).strip().lower()
    route = str(flight.get("route", "")).strip()
    if not re.match(r"^[A-Z0-9]{2,6}$", name):
        raise ValueError("航班号格式不正确，应为2-6位大写字母和数字组合")
    if not airport:
        raise ValueError("机场不能为空")
    if not route:
        raise ValueError("航线不能为空")

    payload = {
        "name": name,
        "airport": airport,
        "route": route,
        "startTime": flight.get("startTime"),
        "createdAt": flight.get("createdAt"),
        "status": flight.get("status", "active"),
    }
    file_name = _normalize_file_name(name)

    _ensure_dirs()
    flight_file = _flights_root() / file_name
    lock_path = _manifest_path().with_suffix(".lock")
    with file_lock(lock_path):
        manifest = _load_manifest()
        existing_names = set()
        for item in manifest:
            manifest_file_name = item.get("name", "")
            existing_names.add(manifest_file_name)
            existing_names.add(str(manifest_file_name).replace(".json", "").upper())
        if name in existing_names or file_name in existing_names:
            raise ValueError("航班号已存在")

        atomic_write_json_with_retry(flight_file, payload)
        if not any(item.get("name") == file_name for item in manifest):
            manifest.append({"name": file_name})
            _save_manifest(manifest)

    payload["fileName"] = file_name
    return {"success": True, "flight": payload, "fileName": file_name}


def delete_flight(file_name: str) -> bool:
    if "/" in file_name or "\\" in file_name:
        raise ValueError("非法文件名")
    flight_file = _flights_root() / file_name
    lock_path = _manifest_path().with_suffix(".lock")
    with file_lock(lock_path):
        if flight_file.exists():
            flight_file.unlink()
        manifest = _load_manifest()
        filtered = [item for item in manifest if item.get("name") != file_name]
        _save_manifest(filtered)
    return True
