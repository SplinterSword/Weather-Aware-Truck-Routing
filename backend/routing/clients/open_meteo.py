"""Open-Meteo weather client (hourly forecast at checkpoint coordinates).

Docs: https://open-meteo.com/en/docs

- ``GET /v1/forecast`` accepts comma-separated ``latitude``/``longitude`` lists;
  with multiple coordinates the JSON response is a **list** of location
  objects (one per requested coordinate, in request order), otherwise a single
  object.
- ``wind_speed_unit=mph`` and ``precipitation_unit=inch`` convert wind, rain,
  showers and **snowfall** (verified live: 0.28 cm -> 0.11 in). Snowfall is
  therefore used as returned, with no cm->inch conversion.
- ``timezone=UTC`` makes every hourly timestamp a UTC ISO string
  (``YYYY-MM-DDTHH:MM``); the app floors each checkpoint ETA to its hour.
"""

from dataclasses import dataclass
from datetime import datetime, timezone

import requests

from .errors import UpstreamError

DEFAULT_BASE_URL = "https://api.open-meteo.com/v1"
CHUNK_SIZE = 50  # coordinates per request; keeps GET URLs comfortably short

HOURLY_FIELDS = "wind_speed_10m,rain,showers,snowfall"


@dataclass(frozen=True)
class WeatherSample:
    """Weather at one checkpoint hour, in the app's units."""

    wind_mph: float
    rain_in_hr: float
    snow_in_hr: float


def _hour_key(moment: datetime) -> str:
    """UTC hour bucket formatted like Open-Meteo's timestamps."""
    hour = moment.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)
    return hour.strftime("%Y-%m-%dT%H:%M")


def _coord_key(lng: float, lat: float) -> tuple[float, float]:
    """Round coordinates (~11 m) so repeated checkpoints share a cache entry."""
    return round(float(lng), 4), round(float(lat), 4)


class OpenMeteoClient:
    """Fetches hourly wind/rain/snow for checkpoint coordinates, with caching."""

    def __init__(
        self,
        session: requests.Session | None = None,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 15,
        chunk_size: int = CHUNK_SIZE,
    ) -> None:
        if chunk_size <= 0:
            raise ValueError("chunk_size must be positive")
        self._session = session if session is not None else requests.Session()
        self._base_url = base_url.rstrip("/")
        self._timeout = timeout
        self._chunk_size = chunk_size
        # (rounded lng, rounded lat, UTC hour) -> WeatherSample
        self._cache: dict[tuple[float, float, str], WeatherSample] = {}

    def samples_for(
        self, points: list[tuple[float, float, datetime]]
    ) -> list[WeatherSample]:
        """Return a weather sample per ``(lng, lat, at)`` point.

        ``at`` must be timezone-aware; it is floored to its UTC hour. Raises
        ``UpstreamError`` if Open-Meteo fails or a requested hour is missing.
        """
        if not points:
            return []

        hours: list[str] = []
        for _, _, at in points:
            if at.tzinfo is None or at.utcoffset() is None:
                raise ValueError("at must be timezone-aware")
            hours.append(_hour_key(at))

        pending: list[tuple[float, float, str]] = []
        for (lng, lat, _), hour in zip(points, hours):
            key = (*_coord_key(lng, lat), hour)
            if key not in self._cache:
                pending.append((lng, lat, hour))
        if pending:
            self._fetch(pending)

        samples: list[WeatherSample] = []
        for (lng, lat, _), hour in zip(points, hours):
            sample = self._cache.get((*_coord_key(lng, lat), hour))
            if sample is None:
                raise UpstreamError(
                    f"Open-Meteo returned no data for {hour} at {lat},{lng}"
                )
            samples.append(sample)
        return samples

    def _fetch(self, pending: list[tuple[float, float, str]]) -> None:
        """Fetch and cache every pending (coordinate, hour) combination."""
        coordinates: dict[tuple[float, float], None] = {}
        for lng, lat, _ in pending:
            coordinates.setdefault(_coord_key(lng, lat))

        hours = sorted(hour for _, _, hour in pending)
        start_hour, end_hour = hours[0], hours[-1]

        coord_items = list(coordinates)
        for start in range(0, len(coord_items), self._chunk_size):
            chunk = coord_items[start : start + self._chunk_size]
            self._fetch_chunk(chunk, start_hour, end_hour)

    def _fetch_chunk(
        self,
        chunk: list[tuple[float, float]],
        start_hour: str,
        end_hour: str,
    ) -> None:
        params = {
            "latitude": ",".join(f"{lat:.6f}" for _, lat in chunk),
            "longitude": ",".join(f"{lng:.6f}" for lng, _ in chunk),
            "hourly": HOURLY_FIELDS,
            "wind_speed_unit": "mph",
            "precipitation_unit": "inch",
            "timezone": "UTC",
            "start_hour": start_hour,
            "end_hour": end_hour,
            "cell_selection": "nearest",
        }
        try:
            response = self._session.get(
                f"{self._base_url}/forecast", params=params, timeout=self._timeout
            )
        except requests.RequestException as exc:
            raise UpstreamError(f"Open-Meteo request failed: {exc}") from exc

        try:
            payload = response.json()
        except ValueError as exc:
            raise UpstreamError("Open-Meteo returned invalid JSON") from exc

        if isinstance(payload, dict) and payload.get("error"):
            raise UpstreamError(
                f"Open-Meteo error: {payload.get('reason', 'unknown error')}"
            )
        if response.status_code != 200:
            raise UpstreamError(
                f"Open-Meteo request failed with status {response.status_code}"
            )

        locations = payload if isinstance(payload, list) else [payload]
        if len(locations) != len(chunk):
            raise UpstreamError("Open-Meteo returned an unexpected number of locations")

        for (lng, lat), location in zip(chunk, locations):
            self._cache_location(_coord_key(lng, lat), location)

    def _cache_location(
        self, coord: tuple[float, float], location: dict
    ) -> None:
        try:
            hourly = location["hourly"]
            times = hourly["time"]
            wind = hourly["wind_speed_10m"]
            rain = hourly["rain"]
            showers = hourly["showers"]
            snow = hourly["snowfall"]
        except (KeyError, TypeError) as exc:
            raise UpstreamError("Open-Meteo response was malformed") from exc

        if not (len(times) == len(wind) == len(rain) == len(showers) == len(snow)):
            raise UpstreamError("Open-Meteo hourly arrays had mismatched lengths")

        for hour, wind_mph, rain_in, showers_in, snow_in in zip(
            times, wind, rain, showers, snow
        ):
            if None in (wind_mph, rain_in, showers_in, snow_in):
                continue
            self._cache[(*coord, hour)] = WeatherSample(
                wind_mph=round(float(wind_mph), 1),
                rain_in_hr=round(float(rain_in) + float(showers_in), 3),
                snow_in_hr=round(float(snow_in), 3),
            )
