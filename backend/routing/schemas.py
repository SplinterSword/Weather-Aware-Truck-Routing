"""Request/response schemas for POST /api/routes.

These mirror the locked frontend contract in
``frontend/src/features/routing/types.ts`` exactly.
"""

from datetime import datetime
from typing import Literal

from ninja import Schema
from pydantic import Field, model_validator


class RouteRequestSchema(Schema):
    origin: str = Field(min_length=1)
    destination: str = Field(min_length=1)
    departure_at: datetime
    load_weight_lb: float = Field(gt=0)

    @model_validator(mode="after")
    def departure_must_be_timezone_aware(self):
        if self.departure_at.tzinfo is None or self.departure_at.utcoffset() is None:
            raise ValueError("departure_at must include a timezone offset")
        return self


class WaypointSchema(Schema):
    label: str
    lng: float
    lat: float


class WeatherSampleSchema(Schema):
    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float


RiskLevel = Literal["low", "moderate", "high", "severe", "no_travel"]


class CheckpointSchema(Schema):
    mile: float
    lng: float
    lat: float
    eta: datetime
    weather: WeatherSampleSchema
    risk: RiskLevel
    reason: str


class RiskMilesSchema(Schema):
    low: float
    moderate: float
    high: float
    severe: float
    no_travel: float


class RouteSummarySchema(Schema):
    distance_mi: float
    duration_min: int
    average_risk: float
    risk_miles: RiskMilesSchema


class RouteOptionSchema(Schema):
    id: str
    label: str
    summary: RouteSummarySchema
    geometry: list[list[float]]  # [lng, lat] pairs
    sampling: dict[str, list[CheckpointSchema]]


class ForecastCellSchema(Schema):
    hour: int
    lng: float
    lat: float
    intensity: float
    risk: RiskLevel


class RouteForecastSchema(Schema):
    route_id: str
    cells: list[ForecastCellSchema]


class ForecastSchema(Schema):
    routes: list[RouteForecastSchema]


class GeocodeSuggestionSchema(Schema):
    label: str
    lng: float
    lat: float


class RouteResponseSchema(Schema):
    request_id: str
    origin: WaypointSchema
    destination: WaypointSchema
    departure_at: datetime
    load_weight_lb: float
    recommended_route_id: str
    recommendation_reason: str
    routes: list[RouteOptionSchema]
    forecast: ForecastSchema


class ErrorSchema(Schema):
    detail: str
