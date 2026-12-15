"""HTTP layer for the routing feature: POST /api/routes."""

from ninja import Router, Status

from .clients.errors import LocationNotFound, UpstreamError
from .schemas import ErrorSchema, RouteRequestSchema, RouteResponseSchema
from .services.plan import plan_trip

router = Router(tags=["routes"])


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
