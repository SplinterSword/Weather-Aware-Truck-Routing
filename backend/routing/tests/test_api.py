"""Contract tests for POST /api/routes (external clients mocked)."""

import json
from collections import Counter
from contextlib import contextmanager
from unittest.mock import Mock, patch

from django.core.cache import cache
from django.test import Client, TestCase

from routing.clients.errors import LocationNotFound, UpstreamError
from routing.clients.graphhopper import GeocodedPlace, RouteCandidate
from routing.clients.open_meteo import WeatherSample

PAYLOAD = {
    "origin": "Chicago, IL",
    "destination": "Dallas, TX",
    "departure_at": "2026-12-16T08:00:00Z",
    "load_weight_lb": 38000,
}

CANDIDATES = [
    RouteCandidate(
        geometry=[[-87.6298, 41.8781], [-96.797, 32.7767]],
        distance_mi=900.0,
        duration_min=800,
    ),
    RouteCandidate(
        geometry=[[-87.6298, 41.8781], [-90.0, 38.0], [-96.797, 32.7767]],
        distance_mi=950.0,
        duration_min=900,
    ),
    RouteCandidate(
        geometry=[[-87.6298, 41.8781], [-96.797, 32.7767]],
        distance_mi=980.0,
        duration_min=1000,
    ),
]


def graphhopper_client(geocode_side_effect=None, directions_side_effect=None):
    client = Mock()
    client.geocode.side_effect = geocode_side_effect or [
        (-87.6298, 41.8781),
        (-96.797, 32.7767),
    ]
    if directions_side_effect is not None:
        client.directions.side_effect = directions_side_effect
    else:
        client.directions.return_value = CANDIDATES
    return client


def weather_client(side_effect=None):
    client = Mock()
    client.samples_for.side_effect = side_effect or (
        lambda points: [
            WeatherSample(wind_mph=10.0, rain_in_hr=0.0, snow_in_hr=0.0)
            for _ in points
        ]
    )
    return client


@contextmanager
def mocked_clients(graphhopper=None, weather=None):
    with patch(
        "routing.services.plan.GraphHopperClient",
        return_value=graphhopper or graphhopper_client(),
    ), patch(
        "routing.services.plan.OpenMeteoClient",
        return_value=weather or weather_client(),
    ):
        yield


class HealthEndpointTests(TestCase):
    def test_health_returns_ok(self):
        response = Client().get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})


class GeocodeEndpointTests(TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def get_geocode(self, query="Chi", **params):
        return Client().get("/api/geocode", {"q": query, **params})

    @patch("routing.api.GraphHopperClient")
    def test_returns_suggestions(self, client_cls):
        client_cls.return_value.geocode_suggestions.return_value = [
            GeocodedPlace("Chicago, Illinois, United States", -87.6298, 41.8781)
        ]
        response = self.get_geocode()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            [{"label": "Chicago, Illinois, United States", "lng": -87.6298, "lat": 41.8781}],
        )
        client_cls.return_value.geocode_suggestions.assert_called_once_with(
            "Chi", limit=5
        )

    def test_empty_query_returns_400(self):
        response = self.get_geocode(query="   ")
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.json())

    @patch("routing.api.GraphHopperClient")
    def test_upstream_failure_returns_502(self, client_cls):
        client_cls.return_value.geocode_suggestions.side_effect = UpstreamError("boom")
        response = self.get_geocode()
        self.assertEqual(response.status_code, 502)

    @patch("routing.api.GraphHopperClient")
    def test_limit_is_clamped(self, client_cls):
        client_cls.return_value.geocode_suggestions.return_value = []
        self.get_geocode(limit=99)
        client_cls.return_value.geocode_suggestions.assert_called_once_with(
            "Chi", limit=5
        )

    @patch("routing.api.GraphHopperClient")
    def test_identical_queries_are_cached(self, client_cls):
        client_cls.return_value.geocode_suggestions.return_value = []
        self.get_geocode()
        self.get_geocode()
        self.assertEqual(
            client_cls.return_value.geocode_suggestions.call_count, 1
        )


class RoutesEndpointTests(TestCase):
    def post_routes(self, payload=PAYLOAD, enforce_csrf=False):
        client = Client(enforce_csrf_checks=enforce_csrf)
        return client.post(
            "/api/routes",
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_success_returns_locked_contract_shape(self):
        with mocked_clients():
            response = self.post_routes()

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(
            set(body),
            {
                "request_id",
                "origin",
                "destination",
                "departure_at",
                "load_weight_lb",
                "recommended_route_id",
                "recommendation_reason",
                "routes",
                "forecast",
            },
        )
        self.assertEqual(
            body["origin"],
            {"label": "Chicago, IL", "lng": -87.6298, "lat": 41.8781},
        )
        self.assertEqual(
            body["destination"],
            {"label": "Dallas, TX", "lng": -96.797, "lat": 32.7767},
        )
        self.assertEqual(body["load_weight_lb"], 38000)
        self.assertTrue(body["departure_at"].startswith("2026-12-16T08:00:00"))

        self.assertEqual(len(body["routes"]), 3)
        self.assertEqual(
            [route["id"] for route in body["routes"]],
            ["route-a", "route-b", "route-c"],
        )
        # All routes have identical (low) risk, so time decides.
        self.assertEqual(body["recommended_route_id"], "route-a")
        self.assertIn("average risk", body["recommendation_reason"])

        first = body["routes"][0]
        self.assertEqual(set(first), {"id", "label", "summary", "geometry", "sampling"})
        self.assertEqual(
            set(first["summary"]),
            {"distance_mi", "duration_min", "average_risk", "risk_miles"},
        )
        self.assertEqual(first["summary"]["distance_mi"], 900.0)
        self.assertEqual(first["summary"]["duration_min"], 800)
        self.assertEqual(first["summary"]["average_risk"], 0.0)
        self.assertEqual(first["summary"]["risk_miles"]["low"], 900.0)
        self.assertAlmostEqual(sum(first["summary"]["risk_miles"].values()), 900.0)

        # 900 mi -> 89/35/17 checkpoints for 10/25/50-mi sampling.
        self.assertEqual(len(first["sampling"]["10"]), 89)
        self.assertEqual(len(first["sampling"]["25"]), 35)
        self.assertEqual(len(first["sampling"]["50"]), 17)

        checkpoint = first["sampling"]["10"][0]
        self.assertEqual(
            set(checkpoint),
            {"mile", "lng", "lat", "eta", "weather", "risk", "reason"},
        )
        self.assertEqual(checkpoint["mile"], 10)
        self.assertEqual(
            checkpoint["weather"],
            {"wind_mph": 10.0, "rain_in_hr": 0.0, "snow_in_hr": 0.0},
        )
        self.assertEqual(checkpoint["risk"], "low")

        forecasts = body["forecast"]["routes"]
        self.assertEqual(
            [entry["route_id"] for entry in forecasts],
            ["route-a", "route-b", "route-c"],
        )
        for entry in forecasts:
            self.assertEqual(set(entry), {"route_id", "cells"})
            cells = entry["cells"]
            self.assertGreater(len(cells), 0)
            per_hour = Counter(cell["hour"] for cell in cells)
            self.assertEqual(set(per_hour), set(range(49)))
            self.assertEqual(len(set(per_hour.values())), 1)
            for cell in cells:
                self.assertEqual(
                    set(cell), {"hour", "lng", "lat", "intensity", "risk"}
                )
                self.assertGreaterEqual(cell["intensity"], 0.0)
                self.assertLessEqual(cell["intensity"], 1.0)

            # Each corridor follows that route's endpoints.
            hour_zero = [cell for cell in cells if cell["hour"] == 0]
            self.assertEqual(
                [hour_zero[0]["lng"], hour_zero[0]["lat"]],
                [-87.6298, 41.8781],
            )
            self.assertEqual(
                [hour_zero[-1]["lng"], hour_zero[-1]["lat"]],
                [-96.797, 32.7767],
            )

    def test_weather_flows_into_risk_and_summary(self):
        weather = weather_client(
            side_effect=lambda points: [WeatherSample(60.0, 0.0, 0.0) for _ in points]
        )
        with mocked_clients(weather=weather):
            body = self.post_routes().json()

        checkpoint = body["routes"][0]["sampling"]["10"][0]
        self.assertEqual(checkpoint["risk"], "no_travel")
        self.assertEqual(checkpoint["reason"], "Wind 60 mph")
        self.assertEqual(
            body["routes"][0]["summary"]["risk_miles"]["no_travel"], 900.0
        )
        forecast_risks = {
            cell["risk"]
            for entry in body["forecast"]["routes"]
            for cell in entry["cells"]
        }
        self.assertEqual(forecast_risks, {"no_travel"})

    def test_success_without_csrf_token(self):
        # The SPA posts cross-origin without a CSRF token; Ninja views are
        # csrf-exempt, so this must succeed even with checks enforced.
        with mocked_clients():
            response = self.post_routes(enforce_csrf=True)
        self.assertEqual(response.status_code, 200)

    def test_unknown_origin_returns_400(self):
        graphhopper = graphhopper_client(
            geocode_side_effect=LocationNotFound("Could not find origin: X")
        )
        with mocked_clients(graphhopper=graphhopper):
            response = self.post_routes()
        self.assertEqual(response.status_code, 400)
        self.assertIn("origin", response.json()["detail"])

    def test_graphhopper_failure_returns_502(self):
        graphhopper = graphhopper_client(
            directions_side_effect=UpstreamError("GraphHopper request failed")
        )
        with mocked_clients(graphhopper=graphhopper):
            response = self.post_routes()
        self.assertEqual(response.status_code, 502)
        self.assertIn("detail", response.json())

    def test_weather_failure_returns_502(self):
        weather = weather_client(
            side_effect=UpstreamError("Open-Meteo request failed")
        )
        with mocked_clients(weather=weather):
            response = self.post_routes()
        self.assertEqual(response.status_code, 502)
        self.assertIn("Open-Meteo", response.json()["detail"])

    def test_invalid_load_weight_returns_400(self):
        response = self.post_routes({**PAYLOAD, "load_weight_lb": 0})
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.json())

    def test_missing_origin_returns_400(self):
        payload = {k: v for k, v in PAYLOAD.items() if k != "origin"}
        response = self.post_routes(payload)
        self.assertEqual(response.status_code, 400)

    def test_naive_departure_returns_400(self):
        response = self.post_routes(
            {**PAYLOAD, "departure_at": "2026-12-16T08:00:00"}
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("timezone", response.json()["detail"])
