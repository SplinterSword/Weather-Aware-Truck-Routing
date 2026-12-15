"""Trip planning orchestration for POST /api/routes.

Slice 1: geocode + 3 GraphHopper truck routes. Weather sampling, risk
scoring, the risk-based recommendation, and the forecast heatmap land in a
later slice — until then the contract's weather fields are empty and the
recommendation is the fastest route.
"""

import uuid

from ..clients.errors import LocationNotFound
from ..clients.graphhopper import GraphHopperClient, RouteCandidate
from ..schemas import RouteRequestSchema

ROUTE_IDS = ["route-a", "route-b", "route-c"]
SAMPLE_INTERVALS = ("10", "25", "50")


def _route_option(route_id: str, candidate: RouteCandidate) -> dict:
    return {
        "id": route_id,
        "label": f"Route {route_id[-1].upper()}",
        "summary": {
            "distance_mi": candidate.distance_mi,
            "duration_min": candidate.duration_min,
            "average_risk": 0,
            "risk_miles": {
                "low": 0,
                "moderate": 0,
                "high": 0,
                "severe": 0,
                "no_travel": 0,
            },
        },
        "geometry": candidate.geometry,
        "sampling": {interval: [] for interval in SAMPLE_INTERVALS},
    }


def plan_trip(payload: RouteRequestSchema, client: GraphHopperClient | None = None) -> dict:
    """Build the RouteResponse dict for a validated request."""
    client = client or GraphHopperClient()

    try:
        origin_lng, origin_lat = client.geocode(payload.origin)
    except LocationNotFound:
        raise LocationNotFound(f"Could not find origin: {payload.origin}") from None
    try:
        destination_lng, destination_lat = client.geocode(payload.destination)
    except LocationNotFound:
        raise LocationNotFound(
            f"Could not find destination: {payload.destination}"
        ) from None

    candidates = client.directions(
        (origin_lng, origin_lat), (destination_lng, destination_lat)
    )

    routes = [
        _route_option(route_id, candidate)
        for route_id, candidate in zip(ROUTE_IDS, candidates)
    ]
    recommended = min(routes, key=lambda route: route["summary"]["duration_min"])

    return {
        "request_id": str(uuid.uuid4()),
        "origin": {
            "label": payload.origin,
            "lng": origin_lng,
            "lat": origin_lat,
        },
        "destination": {
            "label": payload.destination,
            "lng": destination_lng,
            "lat": destination_lat,
        },
        "departure_at": payload.departure_at,
        "load_weight_lb": payload.load_weight_lb,
        "recommended_route_id": recommended["id"],
        "recommendation_reason": "Fastest travel time (weather analysis pending)",
        "routes": routes,
        "forecast": {"cells": []},
    }
