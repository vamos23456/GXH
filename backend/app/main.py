from __future__ import annotations

import time
from typing import Dict

from fastapi import FastAPI
from fastapi import HTTPException
from fastapi import Request
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import (
    CustomRouteSaveRequest,
    FlightCreateRequest,
    NoiseBatchCalculateRequest,
    NoiseCalculateRequest,
    NoiseExposureRequest,
    NoiseGridRequest,
    RouteBoundsRequest,
    RouteComputeRequest,
    RouteStatsRequest,
    RouteValidateRequest,
)
from app.services.algorithm_meta import ALGORITHM_BUDGETS
from app.services.custom_routes import (
    delete_custom_route,
    get_custom_routes_stats,
    load_custom_route_file,
    load_custom_route_manifest,
    save_custom_route,
)
from app.services.flights import create_flight, delete_flight, list_flights
from app.services.metrics import api_metrics
from app.services.route_compute import build_route_samples
from app.services.noise import (
    calculate_aircraft_noise,
    calculate_aircraft_noise_batch,
    calculate_noise_exposure_level,
    generate_noise_grid,
)
from app.services.route_utils import (
    calculate_route_bounds,
    calculate_route_stats,
    validate_route,
)

app = FastAPI(
    title="GLXH Migration API",
    version="0.1.0",
    description="Python backend for migrated route and noise algorithms.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def collect_metrics(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000.0
    api_metrics.record(
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        latency_ms=elapsed_ms,
    )
    return response


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/metrics")
def metrics() -> Dict:
    return api_metrics.snapshot()


@app.post("/api/noise/calculate")
def api_calculate_noise(payload: NoiseCalculateRequest) -> Dict[str, float]:
    level = calculate_aircraft_noise(
        source_noise=payload.source_noise,
        source_pos=payload.source_pos.model_dump(),
        receiver_pos=payload.receiver_pos.model_dump(),
        options=payload.options.model_dump() if payload.options else None,
    )
    return {"noise": level}


@app.post("/api/noise/calculate-batch")
def api_calculate_noise_batch(payload: NoiseBatchCalculateRequest) -> Dict:
    noises = calculate_aircraft_noise_batch(
        source_noise=payload.source_noise,
        source_pos=payload.source_pos.model_dump(),
        receiver_positions=[receiver.model_dump() for receiver in payload.receiver_positions],
        options=payload.options.model_dump() if payload.options else None,
    )
    return {"noises": noises, "count": len(noises)}


@app.post("/api/noise/grid")
def api_generate_noise_grid(payload: NoiseGridRequest) -> Dict:
    source_noise = payload.source_noise
    source_pos = payload.source_pos.model_dump()
    options = payload.options.model_dump() if payload.options else None

    def calculator(grid_pos: Dict) -> float:
        return calculate_aircraft_noise(
            source_noise=source_noise,
            source_pos=source_pos,
            receiver_pos=grid_pos,
            options=options,
        )

    points = generate_noise_grid(
        center=payload.center.model_dump(),
        grid_size=payload.grid_size,
        grid_count=payload.grid_count,
        noise_calculator=calculator,
        threshold=payload.threshold,
    )
    return {"points": points, "count": len(points)}


@app.post("/api/noise/exposure")
def api_noise_exposure(payload: NoiseExposureRequest) -> Dict[str, float]:
    exposure = calculate_noise_exposure_level(payload.noise_history, payload.duration)
    return {"exposure": exposure}


@app.post("/api/route/validate")
def api_validate_route(payload: RouteValidateRequest) -> Dict:
    result = validate_route(payload.route.to_dict())
    return result


@app.post("/api/route/stats")
def api_route_stats(payload: RouteStatsRequest) -> Dict:
    waypoints = [waypoint.to_dict() for waypoint in payload.waypoints]
    return calculate_route_stats(waypoints)


@app.post("/api/route/bounds")
def api_route_bounds(payload: RouteBoundsRequest) -> Dict:
    waypoints = [waypoint.to_dict() for waypoint in payload.waypoints]
    bounds = calculate_route_bounds(waypoints)
    return {"bounds": bounds}


@app.post("/api/route/compute")
def api_route_compute(payload: RouteComputeRequest) -> Dict:
    waypoints = [waypoint.to_dict() for waypoint in payload.waypoints]
    return build_route_samples(
        route=waypoints,
        speed_mps=payload.speed_mps,
        turn_radius_m=payload.turn_radius_m,
        arc_segs=payload.arc_segs,
    )


@app.get("/api/custom-routes")
def api_list_custom_routes(targetDirectory: str = "CUSTOM") -> Dict:
    manifest = load_custom_route_manifest(targetDirectory)
    return {"routes": manifest}


@app.post("/api/custom-routes")
def api_save_custom_route(payload: CustomRouteSaveRequest) -> Dict:
    try:
        return save_custom_route(payload.route.to_dict(), payload.target_directory)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/custom-routes/{file_name}")
def api_get_custom_route(file_name: str, targetDirectory: str = "CUSTOM") -> Dict:
    try:
        waypoints = load_custom_route_file(file_name, targetDirectory)
        return {"waypoints": waypoints}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/custom-routes/{file_name}")
def api_delete_custom_route(file_name: str, targetDirectory: str = "CUSTOM") -> Dict:
    try:
        delete_custom_route(file_name, targetDirectory)
        return {"success": True}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/custom-routes-stats")
def api_custom_routes_stats(targetDirectory: str = "CUSTOM") -> Dict:
    return get_custom_routes_stats(targetDirectory)


@app.get("/api/flights")
def api_list_flights() -> Dict:
    return {"flights": list_flights()}


@app.post("/api/flights")
def api_create_flight(payload: FlightCreateRequest) -> Dict:
    try:
        return create_flight(payload.flight.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/flights/{file_name}")
def api_delete_flight(file_name: str) -> Dict:
    try:
        delete_flight(file_name)
        return {"success": True}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/meta/algorithm-budgets")
def api_algorithm_budgets() -> Dict:
    return ALGORITHM_BUDGETS
