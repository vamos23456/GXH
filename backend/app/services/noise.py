"""Noise calculation logic ported from src/util/NoiseCalculation.js."""

from __future__ import annotations

import math
from functools import lru_cache
from typing import Callable, Dict, List, Optional

REFERENCE_DISTANCE = 1.0

AIRCRAFT_NOISE_LEVELS = {
    "takeoff": 140.0,
    "climb": 120.0,
    "cruise": 100.0,
    "approach": 110.0,
    "landing": 115.0,
}


def calculate_horizontal_distance(pos1: Dict, pos2: Dict) -> float:
    """Haversine distance in meters."""
    r = 6_371_008.8
    lat1 = math.radians(float(pos1["lat"]))
    lat2 = math.radians(float(pos2["lat"]))
    lon1 = math.radians(float(pos1["lon"]))
    lon2 = math.radians(float(pos2["lon"]))

    d_lat = lat2 - lat1
    d_lon = lon2 - lon1
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return r * c


def calculate_3d_distance(pos1: Dict, pos2: Dict) -> float:
    d_horiz = calculate_horizontal_distance(pos1, pos2)
    dz = float(pos1.get("alt", 0.0)) - float(pos2.get("alt", 0.0))
    return math.sqrt(d_horiz * d_horiz + dz * dz)


@lru_cache(maxsize=4096)
def iso9613_absorption(
    f_hz: int = 1000, t_c: int = 15, rh: int = 70, p_kpa_x10: int = 1013
) -> float:
    """
    ISO 9613-1 engineering approximation.
    Args are rounded and cached to match the JS LUT behavior.
    """
    f = max(50, min(10_000, int(f_hz)))
    t_c_float = float(t_c)
    rh_float = float(max(0, min(100, rh)))
    p_kpa = float(p_kpa_x10) / 10.0
    t_k = t_c_float + 273.15

    t0 = 293.15
    p0 = 101.325
    h = rh_float / 100.0
    pr = p_kpa / p0
    tr = t_k / t0

    fr_o = (
        (24 + 4.04e4 * h * (0.02 + h) / (0.391 + h)) * pr * math.pow(tr, -0.5)
    )
    fr_n = (9 + 280 * h * math.exp(-4.170 * math.pow(tr, -1.0 / 3))) * pr * math.pow(
        tr, -0.5
    )

    term1 = 1.84e-11 * (p0 / p_kpa) * math.sqrt(tr)
    term_o = (
        math.pow(tr, -2.5)
        * (0.01275 * math.exp(-2239.1 / t_k))
        * (fr_o / (fr_o**2 + (f / 1000) ** 2))
    )
    term_n = (
        math.pow(tr, -2.5)
        * (0.1068 * math.exp(-3352.0 / t_k))
        * (fr_n / (fr_n**2 + (f / 1000) ** 2))
    )

    alpha_np_per_m = 2 * math.pi * f * f * (term1 + 1.1e-16 * (term_o + term_n))
    alpha_db_per_m = 8.686 * alpha_np_per_m
    return alpha_db_per_m * 1000


def calculate_ground_effect(source_height: float, receiver_height: float, distance: float) -> float:
    h = max(0.1, (source_height + receiver_height) * 0.5)
    k = 2 * math.pi / max(1.0, distance)
    phase = k * (2 * h)
    coeff = 0.6
    gain = 10 * math.log10(1 + coeff * coeff + 2 * coeff * math.cos(phase))
    return max(-3.0, min(6.0, gain))


def calculate_directivity(elevation_deg: float, engine_type: str = "turbofan") -> float:
    el = max(-90.0, min(90.0, elevation_deg))
    if engine_type == "turboprop":
        base = 2.0
    elif engine_type == "jet":
        base = 4.0
    else:
        base = 3.0
    factor = 1.0 + 0.1 * math.sin(math.radians(el - 30))
    return base * factor


def _prepare_noise_context(source_noise: float, source_pos: Dict, options: Optional[Dict] = None) -> Dict:
    opts = options or {}
    temperature = float(opts.get("temperature", 15))
    humidity = float(opts.get("humidity", 70))
    frequency = float(opts.get("frequency", 1000))
    engine_type = str(opts.get("engineType", "turbofan"))

    alt = max(0.0, float(source_pos.get("alt", 0.0)))
    p_kpa = 101.325 * math.pow(1 - 0.0065 * alt / 288.15, 5.256)
    alpha = iso9613_absorption(
        f_hz=round(frequency),
        t_c=round(temperature),
        rh=round(humidity),
        p_kpa_x10=round(p_kpa * 10),
    )
    return {
        "sourceNoise": float(source_noise),
        "sourcePos": source_pos,
        "engineType": engine_type,
        "alpha": alpha,
    }


def _calculate_noise_with_context(context: Dict, receiver_pos: Dict) -> float:
    source_noise = float(context["sourceNoise"])
    source_pos = context["sourcePos"]
    engine_type = context["engineType"]
    alpha = float(context["alpha"])

    d3 = calculate_3d_distance(source_pos, receiver_pos)
    if not d3 > 0:
        return source_noise

    geom = 20 * math.log10(d3 / REFERENCE_DISTANCE)
    atm = alpha * (d3 / 1000.0)

    d_h = calculate_horizontal_distance(source_pos, receiver_pos)
    elev = math.atan2(
        float(source_pos.get("alt", 0.0)) - float(receiver_pos.get("alt", 0.0)),
        d_h,
    )
    direction = calculate_directivity(math.degrees(elev), engine_type)
    ground = calculate_ground_effect(
        float(source_pos.get("alt", 0.0)),
        float(receiver_pos.get("alt", 0.0)),
        max(1.0, d_h),
    )
    level = source_noise - geom - atm + direction + ground
    return max(0.0, level)


def calculate_aircraft_noise(
    source_noise: float,
    source_pos: Dict,
    receiver_pos: Dict,
    options: Optional[Dict] = None,
) -> float:
    context = _prepare_noise_context(source_noise, source_pos, options)
    return _calculate_noise_with_context(context, receiver_pos)


def calculate_aircraft_noise_batch(
    source_noise: float,
    source_pos: Dict,
    receiver_positions: List[Dict],
    options: Optional[Dict] = None,
) -> List[float]:
    context = _prepare_noise_context(source_noise, source_pos, options)
    return [_calculate_noise_with_context(context, receiver) for receiver in receiver_positions]


def get_flight_phase_noise(altitude: float, speed: float, vertical_speed: float) -> float:
    if altitude < 500 and vertical_speed > 5:
        return AIRCRAFT_NOISE_LEVELS["takeoff"]
    if altitude < 3000 and vertical_speed > 2:
        return AIRCRAFT_NOISE_LEVELS["climb"]
    if altitude > 8000:
        return AIRCRAFT_NOISE_LEVELS["cruise"]
    if vertical_speed < -2:
        return AIRCRAFT_NOISE_LEVELS["approach"]
    if altitude < 500 and abs(vertical_speed) < 2:
        return AIRCRAFT_NOISE_LEVELS["landing"]
    return AIRCRAFT_NOISE_LEVELS["cruise"]


def calculate_noise_exposure_level(noise_history: List[float], duration: float) -> float:
    if not noise_history or not math.isfinite(duration) or duration <= 0:
        return 0.0
    total = 0.0
    for level in noise_history:
        total += math.pow(10, level / 10.0)
    leq = 10 * math.log10(total / len(noise_history))
    time_correction = 10 * math.log10(duration / 3600.0)
    return leq + time_correction


def generate_noise_grid(
    center: Dict,
    grid_size: float,
    grid_count: int,
    noise_calculator: Callable[[Dict], float],
    threshold: float = 45.0,
) -> List[Dict]:
    out: List[Dict] = []
    half = grid_count // 2
    cos_lat0 = math.cos(math.radians(float(center["lat"])))
    safe_cos = cos_lat0 if abs(cos_lat0) > 1e-12 else 1e-12

    for i in range(-half, half + 1):
        lat = float(center["lat"]) + (i * grid_size) / 111000.0
        for j in range(-half, half + 1):
            lon = float(center["lon"]) + (j * grid_size) / (111000.0 * safe_cos)
            grid_pos = {"lon": lon, "lat": lat, "alt": 0.0}
            noise = noise_calculator(grid_pos)
            if math.isfinite(noise) and noise >= threshold:
                out.append({"lon": lon, "lat": lat, "noise": noise})
    return out
