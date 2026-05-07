"""Route compute service for Python migration batch 3."""

from __future__ import annotations

import copy
import hashlib
import json
import math
from functools import lru_cache
from typing import Dict, List, Optional, Tuple

WGS84_A = 6378137.0
WGS84_F = 1 / 298.257223563
WGS84_E2 = WGS84_F * (2 - WGS84_F)


def _value_with_aliases(obj: Dict, *keys: str, default=None):
    for key in keys:
        if key in obj:
            return obj[key]
    return default


def _to_float(value, default: float = 0.0) -> float:
    try:
        out = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(out):
        return default
    return out


def _waypoint_to_geodetic(waypoint: Dict) -> Tuple[float, float, float]:
    lon = _to_float(_value_with_aliases(waypoint, "Lon", "lon"))
    lat = _to_float(_value_with_aliases(waypoint, "Lat", "lat"))
    alt = _to_float(_value_with_aliases(waypoint, "Alt", "alt"), 0.0)
    return lon, lat, alt


def geodetic_to_ecef(lon_deg: float, lat_deg: float, alt_m: float) -> Tuple[float, float, float]:
    lon = math.radians(lon_deg)
    lat = math.radians(lat_deg)
    sin_lat = math.sin(lat)
    cos_lat = math.cos(lat)
    n = WGS84_A / math.sqrt(1 - WGS84_E2 * sin_lat * sin_lat)
    x = (n + alt_m) * cos_lat * math.cos(lon)
    y = (n + alt_m) * cos_lat * math.sin(lon)
    z = (n * (1 - WGS84_E2) + alt_m) * sin_lat
    return x, y, z


def ecef_to_geodetic(x: float, y: float, z: float) -> Tuple[float, float, float]:
    lon = math.atan2(y, x)
    p = math.sqrt(x * x + y * y)
    lat = math.atan2(z, p * (1 - WGS84_E2))
    for _ in range(6):
        sin_lat = math.sin(lat)
        n = WGS84_A / math.sqrt(1 - WGS84_E2 * sin_lat * sin_lat)
        lat = math.atan2(z + WGS84_E2 * n * sin_lat, p)
    sin_lat = math.sin(lat)
    n = WGS84_A / math.sqrt(1 - WGS84_E2 * sin_lat * sin_lat)
    alt = p / max(1e-12, math.cos(lat)) - n
    return math.degrees(lon), math.degrees(lat), alt


def vec_add(a, b):
    return a[0] + b[0], a[1] + b[1], a[2] + b[2]


def vec_sub(a, b):
    return a[0] - b[0], a[1] - b[1], a[2] - b[2]


def vec_mul(a, s):
    return a[0] * s, a[1] * s, a[2] * s


def vec_dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vec_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vec_norm(a):
    return math.sqrt(vec_dot(a, a))


def vec_normalize(a):
    n = vec_norm(a)
    if n < 1e-12:
        return 0.0, 0.0, 0.0
    return a[0] / n, a[1] / n, a[2] / n


def vec_distance(a, b):
    return vec_norm(vec_sub(a, b))


def rotate_about_axis(v, axis, angle):
    # Rodrigues' rotation formula
    k = vec_normalize(axis)
    cos_t = math.cos(angle)
    sin_t = math.sin(angle)
    term1 = vec_mul(v, cos_t)
    term2 = vec_mul(vec_cross(k, v), sin_t)
    term3 = vec_mul(k, vec_dot(k, v) * (1 - cos_t))
    return vec_add(vec_add(term1, term2), term3)


def _adaptive_arc_steps(base_arc_segs: int, route_len: int) -> int:
    # 长航线降低单转弯采样密度，短航线保持较高平滑度
    if route_len >= 80:
        factor = 0.5
    elif route_len >= 40:
        factor = 0.65
    elif route_len >= 20:
        factor = 0.8
    else:
        factor = 1.0
    return max(8, min(72, int(base_arc_segs * factor)))


def _normalize_route(route: List[Dict]) -> List[Dict]:
    normalized = []
    for waypoint in route:
        lon, lat, alt = _waypoint_to_geodetic(waypoint)
        normalized.append(
            {
                "lon": round(lon, 7),
                "lat": round(lat, 7),
                "alt": round(alt, 2),
            }
        )
    return normalized


def _route_hash(route: List[Dict]) -> str:
    route_json = json.dumps(route, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(route_json.encode("utf-8")).hexdigest()[:16]


def _compute_route_samples_impl(
    route: List[Dict],
    speed_mps: float = 250.0,
    turn_radius_m: float = 3000.0,
    arc_segs: int = 36,
) -> Dict:
    if not route or len(route) < 2:
        return {"samples": [], "totalDurationSec": 0.0}

    speed = max(1.0, float(speed_mps))
    radius = max(10.0, float(turn_radius_m))
    arc_steps = _adaptive_arc_steps(max(6, int(arc_segs)), len(route))

    carts = []
    for waypoint in route:
        lon, lat, alt = _waypoint_to_geodetic(waypoint)
        carts.append(geodetic_to_ecef(lon, lat, alt))

    samples_xyz: List[Dict] = []
    t_acc = 0.0

    def add_sample(position, seg_type):
        samples_xyz.append({"t": t_acc, "pos": position, "type": seg_type})

    def add_leg(start_pos, end_pos, seg_type):
        nonlocal t_acc
        dist = vec_distance(start_pos, end_pos)
        if dist <= 0:
            return
        t_acc += dist / speed
        samples_xyz.append({"t": t_acc, "pos": end_pos, "type": seg_type})

    prev = carts[0]
    add_sample(prev, "line")

    for i in range(1, len(carts) - 1):
        o = carts[i]
        nxt = carts[i + 1]

        a = vec_sub(prev, o)
        b = vec_sub(nxt, o)
        na = vec_norm(a)
        nb = vec_norm(b)
        cross = vec_cross(a, b)

        if na == 0 or nb == 0 or vec_norm(cross) < 1e-8:
            add_leg(prev, o, "line")
            prev = o
            continue

        cos_theta = max(-1.0, min(1.0, vec_dot(a, b) / (na * nb)))
        theta = math.acos(cos_theta)
        if theta <= math.pi / 2:
            add_leg(prev, o, "line")
            prev = o
            continue

        tan_half = math.tan(theta / 2)
        if abs(tan_half) < 1e-8:
            add_leg(prev, o, "line")
            prev = o
            continue

        min_leg = radius / tan_half
        if na < min_leg or nb < min_leg:
            add_leg(prev, o, "line")
            prev = o
            continue

        a_u = vec_mul(a, 1 / na)
        b_u = vec_mul(b, 1 / nb)
        bis = vec_normalize(vec_add(a_u, b_u))
        sin_half = math.sin(theta / 2)
        if abs(sin_half) < 1e-8:
            add_leg(prev, o, "line")
            prev = o
            continue

        c = vec_add(o, vec_mul(bis, radius / sin_half))
        t_a = vec_add(o, vec_mul(a_u, min_leg))
        t_b = vec_add(o, vec_mul(b_u, min_leg))

        add_leg(prev, t_a, "line")

        v1 = vec_sub(t_a, c)
        v2 = vec_sub(t_b, c)
        v1_n = vec_normalize(v1)
        v2_n = vec_normalize(v2)
        arc_cos = max(-1.0, min(1.0, vec_dot(v1_n, v2_n)))
        arc_angle = math.acos(arc_cos)
        normal = vec_normalize(vec_cross(v1, v2))
        if vec_norm(normal) < 1e-8 or arc_angle <= 1e-8:
            add_leg(t_a, t_b, "line")
            prev = t_b
            continue

        samples_xyz.append({"t": t_acc, "pos": t_a, "type": "arc"})
        last_arc = t_a
        for s in range(1, arc_steps):
            frac = float(s) / float(arc_steps)
            p = rotate_about_axis(v1, normal, arc_angle * frac)
            arc_pt = vec_add(c, p)
            t_acc += vec_distance(last_arc, arc_pt) / speed
            samples_xyz.append({"t": t_acc, "pos": arc_pt, "type": "arc"})
            last_arc = arc_pt

        t_acc += vec_distance(last_arc, t_b) / speed
        samples_xyz.append({"t": t_acc, "pos": t_b, "type": "arc"})
        prev = t_b

    last = carts[-1]
    add_leg(prev, last, "line")

    samples = []
    for sample in samples_xyz:
        lon, lat, alt = ecef_to_geodetic(
            sample["pos"][0], sample["pos"][1], sample["pos"][2]
        )
        samples.append(
            {
                "t": float(sample["t"]),
                "lon": lon,
                "lat": lat,
                "alt": alt,
                "segmentType": sample["type"],
            }
        )

    return {"samples": samples, "totalDurationSec": float(t_acc)}


@lru_cache(maxsize=256)
def _build_route_samples_cached(
    route_json: str, speed_mps: float, turn_radius_m: float, arc_segs: int
) -> Dict:
    route = json.loads(route_json)
    return _compute_route_samples_impl(route, speed_mps, turn_radius_m, arc_segs)


def build_route_samples(
    route: List[Dict],
    speed_mps: float = 250.0,
    turn_radius_m: float = 3000.0,
    arc_segs: int = 36,
) -> Dict:
    if not route or len(route) < 2:
        return {"samples": [], "totalDurationSec": 0.0, "meta": {"cacheHit": False}}

    normalized_route = _normalize_route(route)
    route_json = json.dumps(normalized_route, ensure_ascii=False, separators=(",", ":"))
    route_hash = _route_hash(normalized_route)

    hits_before = _build_route_samples_cached.cache_info().hits
    cached_result = _build_route_samples_cached(
        route_json=route_json,
        speed_mps=round(float(speed_mps), 3),
        turn_radius_m=round(float(turn_radius_m), 3),
        arc_segs=int(arc_segs),
    )
    hits_after = _build_route_samples_cached.cache_info().hits
    cache_hit = hits_after > hits_before

    result = copy.deepcopy(cached_result)
    result["meta"] = {
        "routeHash": route_hash,
        "cacheHit": cache_hit,
        "cacheSize": _build_route_samples_cached.cache_info().currsize,
        "cacheMax": _build_route_samples_cached.cache_info().maxsize,
    }
    return result
