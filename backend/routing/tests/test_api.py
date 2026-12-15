"""Contract tests for POST /api/routes (GraphHopper client mocked)."""

import json
from unittest.mock import patch

from django.test import Client, TestCase

from routing.clients.errors import LocationNotFound, UpstreamError
from routing.clients.graphhopper import RouteCandidate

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


def mock_client(geocode_side_effect=None, directions_side_effect=None):
    """Build a fake GraphHopperClient instance for plan_trip."""
    from unittest.mock import Mock

    client = Mock()
    client.geocode.side_effect = geocode_side_effect or [
        (-87.6298, 41.8781),
        (-96.797, 32.7767),
    ]
    client.directions.side_effect = directions_side_effect or [CANDIDATES]
    client.directions.return_value = CANDIDATES
    return client


class RoutesEndpointTests(TestCase):
    def post_routes(self, payload=PAYLOAD, enforce_csrf=False):
        client = Client(enforce_csrf_checks=enforce_csrf)
        return client.post(
            "/api/routes",
            data=json.dumps(payload),
            content_type="application/json",
        )

    def test_success_returns_locked_contract_shape(self):
        with patch(
            "routing.services.plan.GraphHopperClient",
            return_value=mock_client(),
        ):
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
        # Fastest route wins while weather analysis is pending.
        self.assertEqual(body["recommended_route_id"], "route-a")
        self.assertIn("weather analysis pending", body["recommendation_reason"])

        first = body["routes"][0]
        self.assertEqual(set(first), {"id", "label", "summary", "geometry", "sampling"})
        self.assertEqual(
            set(first["summary"]),
            {"distance_mi", "duration_min", "average_risk", "risk_miles"},
        )
        self.assertEqual(first["summary"]["distance_mi"], 900.0)
        self.assertEqual(first["summary"]["duration_min"], 800)
        self.assertEqual(
            first["summary"]["risk_miles"],
            {"low": 0, "moderate": 0, "high": 0, "severe": 0, "no_travel": 0},
        )
        self.assertEqual(first["sampling"], {"10": [], "25": [], "50": []})
        self.assertEqual(
            first["geometry"], [[-87.6298, 41.8781], [-96.797, 32.7767]]
        )
        self.assertEqual(body["forecast"], {"cells": []})

    def test_success_without_csrf_token(self):
        # The SPA calls cross-origin without a CSRF token; Ninja views are
        # csrf-exempt, so this must succeed even with checks enforced.
        with patch(
            "routing.services.plan.GraphHopperClient",
            return_value=mock_client(),
        ):
            response = self.post_routes(enforce_csrf=True)
        self.assertEqual(response.status_code, 200)

    def test_unknown_origin_returns_400(self):
        client = mock_client(
            geocode_side_effect=LocationNotFound("Could not find origin: X")
        )
        with patch(
            "routing.services.plan.GraphHopperClient", return_value=client
        ):
            response = self.post_routes()
        self.assertEqual(response.status_code, 400)
        self.assertIn("origin", response.json()["detail"])

    def test_upstream_failure_returns_502(self):
        client = mock_client(
            directions_side_effect=UpstreamError("GraphHopper request failed")
        )
        with patch(
            "routing.services.plan.GraphHopperClient", return_value=client
        ):
            response = self.post_routes()
        self.assertEqual(response.status_code, 502)
        self.assertIn("detail", response.json())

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
