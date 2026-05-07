"""Pydantic schemas for API contracts."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class Position(BaseModel):
    lon: float
    lat: float
    alt: float = 0.0


class NoiseOptions(BaseModel):
    temperature: float = 15.0
    humidity: float = 70.0
    frequency: float = 1000.0
    engineType: str = "turbofan"


class NoiseCalculateRequest(BaseModel):
    source_noise: float = Field(..., alias="sourceNoise")
    source_pos: Position = Field(..., alias="sourcePos")
    receiver_pos: Position = Field(..., alias="receiverPos")
    options: Optional[NoiseOptions] = None

    model_config = ConfigDict(populate_by_name=True)


class NoiseBatchCalculateRequest(BaseModel):
    source_noise: float = Field(..., alias="sourceNoise")
    source_pos: Position = Field(..., alias="sourcePos")
    receiver_positions: List[Position] = Field(..., alias="receiverPositions")
    options: Optional[NoiseOptions] = None

    model_config = ConfigDict(populate_by_name=True)


class NoiseGridRequest(BaseModel):
    center: Position
    grid_size: float = Field(..., alias="gridSize", gt=0)
    grid_count: int = Field(..., alias="gridCount", ge=1)
    source_noise: float = Field(..., alias="sourceNoise")
    source_pos: Position = Field(..., alias="sourcePos")
    threshold: float = 45.0
    options: Optional[NoiseOptions] = None

    model_config = ConfigDict(populate_by_name=True)


class NoiseExposureRequest(BaseModel):
    noise_history: List[float] = Field(..., alias="noiseHistory")
    duration: float

    model_config = ConfigDict(populate_by_name=True)


class WaypointPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: Optional[str] = None
    Id: Optional[str] = None
    Lon: Optional[float] = None
    Lat: Optional[float] = None
    Alt: Optional[float] = None
    lon: Optional[float] = None
    lat: Optional[float] = None
    alt: Optional[float] = None

    def to_dict(self) -> Dict[str, Any]:
        return self.model_dump(exclude_none=True)


class RoutePayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: Optional[str] = None
    waypoints: List[WaypointPayload] = Field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        data = self.model_dump(exclude_none=True)
        data["waypoints"] = [waypoint.to_dict() for waypoint in self.waypoints]
        return data


class RouteValidateRequest(BaseModel):
    route: RoutePayload


class RouteStatsRequest(BaseModel):
    waypoints: List[WaypointPayload]


class RouteBoundsRequest(BaseModel):
    waypoints: List[WaypointPayload]


class RouteComputeRequest(BaseModel):
    waypoints: List[WaypointPayload]
    speed_mps: float = Field(250.0, alias="speedMps")
    turn_radius_m: float = Field(3000.0, alias="turnRadiusM")
    arc_segs: int = Field(36, alias="arcSegs")

    model_config = ConfigDict(populate_by_name=True)


class CustomRouteSaveRequest(BaseModel):
    route: RoutePayload
    target_directory: str = Field("CUSTOM", alias="targetDirectory")

    model_config = ConfigDict(populate_by_name=True)


class FlightPayload(BaseModel):
    model_config = ConfigDict(extra="allow")

    name: str
    airport: str
    route: str
    startTime: Optional[str] = None
    createdAt: Optional[str] = None
    status: Optional[str] = "active"


class FlightCreateRequest(BaseModel):
    flight: FlightPayload
