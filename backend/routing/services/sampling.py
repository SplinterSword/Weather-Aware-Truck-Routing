"""Checkpoint sampling along a route geometry.

Pure domain logic (no Django, no network): given a route geometry as
``[lng, lat]`` pairs, the provider's reported distance and duration, a
departure time and a sampling interval, place a checkpoint every N miles and
assign each one its estimated arrival time.

The geometry's geodesic length rarely equals the provider's road distance
exactly (simplification, elevation, snapping), so mile marks are mapped onto
the geometry by scaling its length to the reported ``distance_mi``. A
checkpoint is only emitted strictly before the destination, matching the
frontend's fixture behaviour; the tail shorter than one interval belongs to
the last checkpoint when risk miles are aggregated later.
"""

from bisect import bisect_left
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import asin, cos, radians, sin, sqrt

EARTH_RADIUS_MI = 3958.8

LngLat = list[float]


@dataclass(frozen=True)
class SampledPoint:
    """A checkpoint position on the route, before weather/risk are applied."""

    mile: int
    lng: float
    lat: float
    eta: datetime


def _haversine_miles(start: LngLat, end: LngLat) -> float:
    """Great-circle distance in miles between two ``[lng, lat]`` points."""
    d_lat = radians(end[1] - start[1])
    d_lng = radians(end[0] - start[0])
    lat1 = radians(start[1])
    lat2 = radians(end[1])
    h = sin(d_lat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(d_lng / 2) ** 2
    return 2 * EARTH_RADIUS_MI * asin(min(1, sqrt(h)))


def _cumulative_miles(geometry: list[LngLat]) -> list[float]:
    cumulative = [0.0]
    for start, end in zip(geometry, geometry[1:]):
        cumulative.append(cumulative[-1] + _haversine_miles(start, end))
    return cumulative


def _point_at(
    geometry: list[LngLat], cumulative: list[float], target: float
) -> tuple[float, float]:
    """Interpolate the geometry position at ``target`` miles (geodesic)."""
    index = bisect_left(cumulative, target)
    if index <= 0:
        return geometry[0][0], geometry[0][1]
    if index >= len(geometry):
        return geometry[-1][0], geometry[-1][1]

    start = geometry[index - 1]
    end = geometry[index]
    span = cumulative[index] - cumulative[index - 1]
    fraction = 0.0 if span == 0 else (target - cumulative[index - 1]) / span
    fraction = min(1.0, max(0.0, fraction))
    return (
        start[0] + (end[0] - start[0]) * fraction,
        start[1] + (end[1] - start[1]) * fraction,
    )


def points_at_miles(
    geometry: list[LngLat],
    distance_mi: float,
    interval_mi: int,
) -> list[tuple[int, float, float]]:
    """Return ``(mile, lng, lat)`` every ``interval_mi`` miles along a route.

    Positions are mapped onto the geometry by scaling its geodesic length to
    the provider-reported ``distance_mi``. Marks at or past the destination are
    not returned. Shared with the forecast corridor.

    Raises:
        ValueError: if ``interval_mi`` is not positive.
    """
    if interval_mi <= 0:
        raise ValueError("interval_mi must be positive")
    if distance_mi <= 0 or len(geometry) < 2:
        return []

    cumulative = _cumulative_miles(geometry)
    geometry_length = cumulative[-1]
    if geometry_length <= 0:
        return []

    # Geometry miles per reported route mile.
    scale = geometry_length / distance_mi

    points: list[tuple[int, float, float]] = []
    mile = interval_mi
    while mile < distance_mi:
        lng, lat = _point_at(geometry, cumulative, mile * scale)
        points.append((int(mile), round(lng, 6), round(lat, 6)))
        mile += interval_mi
    return points


def sample_checkpoints(
    geometry: list[LngLat],
    distance_mi: float,
    duration_min: float,
    interval_mi: int,
    departure_at: datetime,
) -> list[SampledPoint]:
    """Return checkpoints every ``interval_mi`` miles along a route.

    Args:
        geometry: Route shape as ``[lng, lat]`` pairs (GraphHopper order).
        distance_mi: Provider-reported road distance in miles.
        duration_min: Provider-reported travel time in minutes.
        interval_mi: Sampling interval (e.g. 10, 25 or 50).
        departure_at: Timezone-aware departure time.

    Raises:
        ValueError: if ``interval_mi`` is not positive.
    """
    positions = points_at_miles(geometry, distance_mi, interval_mi)
    if duration_min <= 0:
        return []

    return [
        SampledPoint(
            mile=mile,
            lng=lng,
            lat=lat,
            eta=departure_at
            + timedelta(seconds=round((mile / distance_mi) * duration_min * 60)),
        )
        for mile, lng, lat in positions
    ]
