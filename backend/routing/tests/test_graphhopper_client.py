"""Unit tests for the GraphHopper client (no network)."""

from django.test import SimpleTestCase

from routing.clients.errors import LocationNotFound, UpstreamError
from routing.clients.graphhopper import GraphHopperClient


class FakeResponse:
    def __init__(self, status_code=200, payload=None):
        self.status_code = status_code
        self._payload = payload or {}

    def json(self):
        return self._payload


class FakeSession:
    def __init__(self, get_response=None, post_response=None):
        self.get_response = get_response
        self.post_response = post_response
        self.get_calls = []
        self.post_calls = []

    def get(self, url, params=None, timeout=None):
        self.get_calls.append({"url": url, "params": params, "timeout": timeout})
        return self.get_response

    def post(self, url, params=None, json=None, timeout=None):
        self.post_calls.append(
            {"url": url, "params": params, "json": json, "timeout": timeout}
        )
        return self.post_response


def path(distance_m, time_ms, coordinates):
    return {
        "distance": distance_m,
        "time": time_ms,
        "points": {"coordinates": coordinates},
    }


class GeocodeTests(SimpleTestCase):
    def test_geocode_returns_lng_lat_from_first_hit(self):
        session = FakeSession(
            get_response=FakeResponse(
                payload={
                    "hits": [
                        {"point": {"lat": 41.8781, "lng": -87.6298}},
                        {"point": {"lat": 0, "lng": 0}},
                    ]
                }
            )
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        self.assertEqual(client.geocode("Chicago, IL"), (-87.6298, 41.8781))
        self.assertEqual(session.get_calls[0]["params"]["q"], "Chicago, IL")
        self.assertEqual(session.get_calls[0]["params"]["limit"], 1)

    def test_geocode_no_hits_raises_location_not_found(self):
        session = FakeSession(get_response=FakeResponse(payload={"hits": []}))
        client = GraphHopperClient(api_key="test-key", session=session)
        with self.assertRaises(LocationNotFound):
            client.geocode("Nowhereville")

    def test_geocode_suggestions_maps_hits(self):
        session = FakeSession(
            get_response=FakeResponse(
                payload={
                    "hits": [
                        {
                            "name": "Chicago",
                            "state": "Illinois",
                            "country": "United States",
                            "point": {"lat": 41.8781, "lng": -87.6298},
                        },
                        {
                            "name": "Paris",
                            "country": "France",
                            "point": {"lat": 48.8566, "lng": 2.3522},
                        },
                    ]
                }
            )
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        places = client.geocode_suggestions("Chi", limit=5)
        self.assertEqual(
            [place.label for place in places],
            ["Chicago, Illinois, United States", "Paris, France"],
        )
        self.assertEqual((places[0].lng, places[0].lat), (-87.6298, 41.8781))
        self.assertEqual(session.get_calls[0]["params"]["limit"], 5)

    def test_geocode_suggestions_falls_back_to_coordinates_for_label(self):
        session = FakeSession(
            get_response=FakeResponse(
                payload={"hits": [{"point": {"lat": 1.5, "lng": 2.5}}]}
            )
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        self.assertEqual(client.geocode_suggestions("x")[0].label, "1.5, 2.5")

    def test_geocode_suggestions_empty_hits(self):
        session = FakeSession(get_response=FakeResponse(payload={"hits": []}))
        client = GraphHopperClient(api_key="test-key", session=session)
        self.assertEqual(client.geocode_suggestions("nowhere"), [])

    def test_geocode_suggestions_malformed_hit_raises(self):
        session = FakeSession(
            get_response=FakeResponse(payload={"hits": [{"name": "Broken"}]})
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        with self.assertRaises(UpstreamError):
            client.geocode_suggestions("x")

    def test_geocode_http_error_raises_upstream_error(self):
        session = FakeSession(get_response=FakeResponse(status_code=500))
        client = GraphHopperClient(api_key="test-key", session=session)
        with self.assertRaises(UpstreamError):
            client.geocode("Chicago, IL")

    def test_missing_api_key_raises_upstream_error(self):
        client = GraphHopperClient(api_key="", session=FakeSession())
        with self.assertRaises(UpstreamError):
            client.geocode("Chicago, IL")


class DirectionsTests(SimpleTestCase):
    def test_directions_converts_units_and_keeps_geometry(self):
        # 1609344 m = 1000 mi, 3600000 ms = 60 min
        session = FakeSession(
            post_response=FakeResponse(
                payload={
                    "paths": [
                        path(1609344, 3600000, [[-87.6, 41.8], [-96.7, 32.7]]),
                        path(3218688, 7200000, [[-87.6, 41.8], [-96.7, 32.7]]),
                    ]
                }
            )
        )
        # Explicit profile: local .env may set GRAPHHOPPER_PROFILE=car (see skill.md §10).
        client = GraphHopperClient(api_key="test-key", profile="truck", session=session)
        routes = client.directions((-87.6298, 41.8781), (-96.797, 32.7767))

        self.assertEqual(len(routes), 2)
        self.assertEqual(routes[0].distance_mi, 1000.0)
        self.assertEqual(routes[0].duration_min, 60)
        self.assertEqual(routes[1].distance_mi, 2000.0)
        self.assertEqual(routes[1].duration_min, 120)
        self.assertEqual(routes[0].geometry, [[-87.6, 41.8], [-96.7, 32.7]])

        body = session.post_calls[0]["json"]
        self.assertEqual(body["algorithm"], "alternative_route")
        self.assertEqual(body["alternative_route.max_paths"], 3)
        self.assertEqual(body["profile"], "truck")
        self.assertEqual(body["points_encoded"], False)
        self.assertEqual(
            body["points"], [[-87.6298, 41.8781], [-96.797, 32.7767]]
        )

    def test_directions_caps_at_three_routes(self):
        session = FakeSession(
            post_response=FakeResponse(
                payload={
                    "paths": [
                        path(1000, 60000, [[0, 0], [1, 1]]),
                        path(2000, 120000, [[0, 0], [1, 1]]),
                        path(3000, 180000, [[0, 0], [1, 1]]),
                        path(4000, 240000, [[0, 0], [1, 1]]),
                    ]
                }
            )
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        routes = client.directions((0, 0), (1, 1))
        self.assertEqual(len(routes), 3)

    def test_directions_no_paths_raises_upstream_error(self):
        session = FakeSession(
            post_response=FakeResponse(payload={"message": "Cannot find route"})
        )
        client = GraphHopperClient(api_key="test-key", session=session)
        with self.assertRaises(UpstreamError):
            client.directions((0, 0), (1, 1))

    def test_directions_http_error_raises_upstream_error(self):
        session = FakeSession(post_response=FakeResponse(status_code=429))
        client = GraphHopperClient(api_key="test-key", session=session)
        with self.assertRaises(UpstreamError):
            client.directions((0, 0), (1, 1))
