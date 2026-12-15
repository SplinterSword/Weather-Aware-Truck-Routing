"""Root Ninja API instance, mounted at /api/ in config/urls.py."""

from ninja import NinjaAPI
from ninja.errors import ValidationError

from routing.api import router as routes_router
from routing.clients.errors import LocationNotFound, UpstreamError

api = NinjaAPI(title="Weather-Aware Truck Routing API", version="1.0.0")


@api.get("/health", tags=["health"])
def health(request):
    """Liveness probe: the process is up (no third-party API calls)."""
    return {"status": "ok"}


@api.exception_handler(LocationNotFound)
def handle_location_not_found(request, exc: LocationNotFound):
    return api.create_response(request, {"detail": str(exc)}, status=400)


@api.exception_handler(UpstreamError)
def handle_upstream_error(request, exc: UpstreamError):
    return api.create_response(request, {"detail": str(exc)}, status=502)


@api.exception_handler(ValidationError)
def handle_validation_error(request, exc: ValidationError):
    # Ninja returns 422 by default; normalize to 400 {"detail": ...} to match
    # the frontend's expected error shape.
    first = exc.errors[0] if exc.errors else {}
    detail = first.get("msg", "Invalid request")
    return api.create_response(request, {"detail": detail}, status=400)


api.add_router("", routes_router)
