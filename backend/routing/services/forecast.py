"""Corridor forecast grid for the 0-48 h heatmap.

Samples the recommended route's corridor every 25 miles and, for every hour
from departure to +48 h, produces one heatmap cell with a continuous
``intensity`` weight and the PDF risk level (load rules included).
"""

from datetime import datetime, timedelta

from ..clients.open_meteo import OpenMeteoClient, WeatherSample
from .risk import assess
from .sampling import points_at_miles

CORRIDOR_INTERVAL_MI = 25
FORECAST_MAX_HOUR = 48
INTENSITY_FLOOR = 0.05


def _intensity(weather: WeatherSample) -> float:
    """0-1 heatmap weight from the worst normalized hazard.

    Denominators are the no-travel thresholds (55 mph wind, 1 in/hr rain,
    3 in/hr snow), so 1.0 means conditions at the no-travel boundary. The
    small floor keeps a clear-weather corridor faintly visible.
    """
    hazard = max(
        weather.wind_mph / 55.0,
        weather.rain_in_hr / 1.0,
        weather.snow_in_hr / 3.0,
    )
    return round(min(1.0, max(INTENSITY_FLOOR, hazard)), 2)


def _corridor(
    geometry: list[list[float]], distance_mi: float
) -> list[tuple[float, float]]:
    """Evenly spaced ``(lng, lat)`` points from origin to destination."""
    if len(geometry) < 2 or distance_mi <= 0:
        return []

    points = [(float(geometry[0][0]), float(geometry[0][1]))]
    points.extend(
        (lng, lat)
        for _, lng, lat in points_at_miles(
            geometry, distance_mi, CORRIDOR_INTERVAL_MI
        )
    )
    points.append((float(geometry[-1][0]), float(geometry[-1][1])))

    corridor: list[tuple[float, float]] = []
    for point in points:
        if not corridor or point != corridor[-1]:
            corridor.append(point)
    return corridor


def build_forecast(
    geometry: list[list[float]],
    distance_mi: float,
    departure_at: datetime,
    load_weight_lb: float,
    weather_client: OpenMeteoClient,
) -> dict:
    """Return the contract's forecast object: ``{"cells": [...]}``.

    Cells are hour-major (hour 0's corridor points first, then hour 1, ...),
    each with ``hour``, ``lng``, ``lat``, ``intensity`` and ``risk``.
    """
    corridor = _corridor(geometry, distance_mi)
    if not corridor:
        return {"cells": []}

    moments = [
        (lng, lat, departure_at + timedelta(hours=hour))
        for hour in range(FORECAST_MAX_HOUR + 1)
        for lng, lat in corridor
    ]
    samples = weather_client.samples_for(moments)

    cells = []
    per_hour = len(corridor)
    for index, sample in enumerate(samples):
        hour, position = divmod(index, per_hour)
        lng, lat = corridor[position]
        cells.append(
            {
                "hour": hour,
                "lng": round(lng, 4),
                "lat": round(lat, 4),
                "intensity": _intensity(sample),
                "risk": assess(sample, load_weight_lb).risk,
            }
        )
    return {"cells": cells}
