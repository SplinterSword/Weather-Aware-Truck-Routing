"""GraphHopper Directions API client: geocoding + truck routing.

Docs: https://docs.graphhopper.com/

- Geocode: ``GET /geocode?q=<text>&limit=1`` -> ``hits[0].point`` ({lat, lng})
- Directions: ``POST /route`` with ``algorithm=alternative_route`` returns up
  to ``alternative_route.max_paths`` routes without flexible mode
  (``ch.disable``). Each path has ``distance`` (meters), ``time``
  (milliseconds), and ``points.coordinates`` ([lon, lat] pairs when
  ``points_encoded=false``).
"""

from dataclasses import dataclass
from typing import Any

import requests
from django.conf import settings

from .errors import LocationNotFound, UpstreamError

METERS_PER_MILE = 1609.344
MS_PER_MINUTE = 60_000
MAX_ROUTES = 3


@dataclass(frozen=True)
class RouteCandidate:
    """One routed alternative, normalized to frontend units."""

    geometry: list[list[float]]  # [lng, lat] pairs
    distance_mi: float
    duration_min: int


@dataclass(frozen=True)
class GeocodedPlace:
    """One geocoding hit, ready to be offered as an autocomplete suggestion."""

    label: str
    lng: float
    lat: float


class GraphHopperClient:
    """Thin client over the GraphHopper hosted Directions API."""

    def __init__(
        self,
        api_key: str | None = None,
        base_url: str | None = None,
        profile: str | None = None,
        session: Any = None,
        timeout: float = 15,
    ) -> None:
        self._api_key = (
            api_key if api_key is not None else getattr(settings, "GRAPHHOPPER_API_KEY", "")
        )
        self._base_url = (
            base_url
            if base_url is not None
            else getattr(settings, "GRAPHHOPPER_BASE_URL", "https://graphhopper.com/api/1")
        ).rstrip("/")
        self._profile = (
            profile
            if profile is not None
            else getattr(settings, "GRAPHHOPPER_PROFILE", "truck")
        )
        self._session = session if session is not None else requests.Session()
        self._timeout = timeout

    def _require_key(self) -> str:
        if not self._api_key:
            raise UpstreamError("GraphHopper API key is not configured")
        return self._api_key

    def _get_json(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._base_url}{path}"
        try:
            response = self._session.get(url, params=params, timeout=self._timeout)
        except requests.RequestException as exc:
            raise UpstreamError(f"GraphHopper request failed: {exc}") from exc
        if response.status_code != 200:
            raise UpstreamError(
                f"GraphHopper request failed with status {response.status_code}"
            )
        try:
            data = response.json()
        except ValueError as exc:
            raise UpstreamError("GraphHopper returned invalid JSON") from exc
        if not isinstance(data, dict):
            raise UpstreamError("GraphHopper returned an unexpected response")
        return data

    def _post_json(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._base_url}{path}"
        try:
            response = self._session.post(
                url,
                params={"key": self._require_key()},
                json=payload,
                timeout=self._timeout,
            )
        except requests.RequestException as exc:
            raise UpstreamError(f"GraphHopper request failed: {exc}") from exc
        if response.status_code != 200:
            raise UpstreamError(
                f"GraphHopper request failed with status {response.status_code}"
            )
        try:
            data = response.json()
        except ValueError as exc:
            raise UpstreamError("GraphHopper returned invalid JSON") from exc
        if not isinstance(data, dict):
            raise UpstreamError("GraphHopper returned an unexpected response")
        return data

    def geocode_suggestions(self, text: str, limit: int = 5) -> list[GeocodedPlace]:
        """Return geocoding hits as autocomplete suggestions (may be empty).

        GraphHopper's default geocoder matches the beginning of words, which
        suits type-ahead. Raises ``UpstreamError`` for transport/malformed
        responses.
        """
        data = self._get_json(
            "/geocode",
            params={"q": text, "limit": limit, "key": self._require_key()},
        )
        hits = data.get("hits") or []
        places: list[GeocodedPlace] = []
        for hit in hits:
            try:
                point = hit["point"]
                lng = float(point["lng"])
                lat = float(point["lat"])
            except (KeyError, TypeError, ValueError) as exc:
                raise UpstreamError(
                    "GraphHopper geocode response was malformed"
                ) from exc
            parts = [hit.get("name"), hit.get("state"), hit.get("country")]
            label = ", ".join(part for part in parts if part)
            places.append(
                GeocodedPlace(label=label or f"{lat}, {lng}", lng=lng, lat=lat)
            )
        return places

    def geocode(self, text: str) -> tuple[float, float]:
        """Resolve a place label to ``(lng, lat)``.

        Raises ``LocationNotFound`` when GraphHopper has no match.
        """
        places = self.geocode_suggestions(text, limit=1)
        if not places:
            raise LocationNotFound(f"Could not find location: {text}")
        return places[0].lng, places[0].lat

    def directions(
        self,
        origin: tuple[float, float],
        destination: tuple[float, float],
    ) -> list[RouteCandidate]:
        """Return up to 3 alternative routes between two ``(lng, lat)`` points."""
        payload = {
            "points": [
                [origin[0], origin[1]],
                [destination[0], destination[1]],
            ],
            "profile": self._profile,
            "algorithm": "alternative_route",
            "alternative_route.max_paths": MAX_ROUTES,
            "points_encoded": False,
            "instructions": False,
            "calc_points": True,
        }
        data = self._post_json("/route", payload)
        paths = data.get("paths") or []
        if not paths:
            message = data.get("message") or "GraphHopper returned no routes"
            raise UpstreamError(f"GraphHopper routing failed: {message}")

        candidates: list[RouteCandidate] = []
        for path in paths[:MAX_ROUTES]:
            try:
                coordinates = path["points"]["coordinates"]
                geometry = [[float(pair[0]), float(pair[1])] for pair in coordinates]
                distance_mi = float(path["distance"]) / METERS_PER_MILE
                duration_min = round(float(path["time"]) / MS_PER_MINUTE)
            except (KeyError, TypeError, ValueError, IndexError) as exc:
                raise UpstreamError("GraphHopper route response was malformed") from exc
            if len(geometry) < 2:
                continue
            candidates.append(
                RouteCandidate(
                    geometry=geometry,
                    distance_mi=round(distance_mi, 1),
                    duration_min=duration_min,
                )
            )
        if not candidates:
            raise UpstreamError("GraphHopper returned no usable routes")
        return candidates
