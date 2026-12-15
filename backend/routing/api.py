"""HTTP layer for the routing feature: POST /api/routes, GET /api/geocode."""

from django.core.cache import cache
from ninja import Router, Status

from .clients.errors import LocationNotFound, UpstreamError
from .clients.graphhopper import GraphHopperClient
from .schemas import (
    ErrorSchema,
    GeocodeSuggestionSchema,
    RouteRequestSchema,
    RouteResponseSchema,
)
from .services.plan import plan_trip

router = Router(tags=["routes"])

MAX_SUGGESTIONS = 5
SUGGESTION_CACHE_SECONDS = 3600


@router.post(
    "/routes",
    response={200: RouteResponseSchema, 400: ErrorSchema, 502: ErrorSchema},
)
def create_routes(request, payload: RouteRequestSchema):
    try:
        return plan_trip(payload)
    except LocationNotFound as exc:
        return Status(400, {"detail": str(exc)})
    except UpstreamError as exc:
        return Status(502, {"detail": str(exc)})


@router.get(
    "/geocode",
    response={200: list[GeocodeSuggestionSchema], 400: ErrorSchema, 502: ErrorSchema},
)
def geocode_suggestions(request, q: str, limit: int = MAX_SUGGESTIONS):
    """Type-ahead suggestions for origin/destination (proxies GraphHopper)."""
    query = q.strip()
    if not query:
        return Status(400, {"detail": "q must not be empty"})

    limit = max(1, min(limit, MAX_SUGGESTIONS))
    cache_key = f"geocode:{query.lower()}:{limit}"
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    places = GraphHopperClient().geocode_suggestions(query, limit=limit)
    suggestions = [
        {"label": place.label, "lng": place.lng, "lat": place.lat}
        for place in places
    ]
    cache.set(cache_key, suggestions, timeout=SUGGESTION_CACHE_SECONDS)
    return suggestions
