"""Trip planning orchestration for POST /api/routes."""

import uuid

from ..clients.errors import LocationNotFound
from ..clients.graphhopper import GraphHopperClient, RouteCandidate
from ..clients.open_meteo import OpenMeteoClient, WeatherSample
from ..schemas import RouteRequestSchema
from .forecast import build_forecast
from .recommendation import recommend
from .risk import assess
from .sampling import SampledPoint, sample_checkpoints
from .summary import summarize

ROUTE_IDS = ["route-a", "route-b", "route-c"]
SAMPLE_INTERVALS = (10, 25, 50)


def _checkpoint(
    point: SampledPoint, weather: WeatherSample, load_weight_lb: float
) -> dict:
    assessment = assess(weather, load_weight_lb)
    return {
        "mile": point.mile,
        "lng": point.lng,
        "lat": point.lat,
        "eta": point.eta,
        "weather": {
            "wind_mph": weather.wind_mph,
            "rain_in_hr": weather.rain_in_hr,
            "snow_in_hr": weather.snow_in_hr,
        },
        "risk": assessment.risk,
        "reason": assessment.reason,
    }


def _route_option(
    route_id: str,
    candidate: RouteCandidate,
    payload: RouteRequestSchema,
    weather_client: OpenMeteoClient,
) -> dict:
    sampling = {}
    for interval in SAMPLE_INTERVALS:
        points = sample_checkpoints(
            candidate.geometry,
            candidate.distance_mi,
            candidate.duration_min,
            interval,
            payload.departure_at,
        )
        samples = weather_client.samples_for(
            [(point.lng, point.lat, point.eta) for point in points]
        )
        sampling[str(interval)] = [
            _checkpoint(point, sample, payload.load_weight_lb)
            for point, sample in zip(points, samples)
        ]

    risk_miles, average_risk = summarize(sampling["10"], candidate.distance_mi)
    return {
        "id": route_id,
        "label": f"Route {route_id[-1].upper()}",
        "summary": {
            "distance_mi": candidate.distance_mi,
            "duration_min": candidate.duration_min,
            "average_risk": average_risk,
            "risk_miles": risk_miles,
        },
        "geometry": candidate.geometry,
        "sampling": sampling,
    }


def plan_trip(
    payload: RouteRequestSchema,
    client: GraphHopperClient | None = None,
    weather_client: OpenMeteoClient | None = None,
) -> dict:
    """Build the RouteResponse dict for a validated request."""
    client = client or GraphHopperClient()
    weather_client = weather_client or OpenMeteoClient()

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
        _route_option(route_id, candidate, payload, weather_client)
        for route_id, candidate in zip(ROUTE_IDS, candidates)
    ]
    recommended_id, recommendation_reason = recommend(routes)
    forecast = {
        "routes": [
            {
                "route_id": route["id"],
                **build_forecast(
                    route["geometry"],
                    route["summary"]["distance_mi"],
                    payload.departure_at,
                    payload.load_weight_lb,
                    weather_client,
                ),
            }
            for route in routes
        ]
    }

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
        "recommended_route_id": recommended_id,
        "recommendation_reason": recommendation_reason,
        "routes": routes,
        "forecast": forecast,
    }
