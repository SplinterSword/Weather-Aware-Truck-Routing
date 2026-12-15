"""Unit tests for the Open-Meteo client (fake HTTP session, no network)."""

from datetime import datetime, timezone

import requests
from django.test import SimpleTestCase

from routing.clients.errors import UpstreamError
from routing.clients.open_meteo import OpenMeteoClient, WeatherSample

AT = datetime(2026, 12, 16, 8, 37, tzinfo=timezone.utc)
HOUR = "2026-12-16T08:00"


def location(
    wind=(10.0,),
    rain=(0.0,),
    showers=(0.0,),
    snow=(0.0,),
    times=(HOUR,),
):
    return {
        "hourly": {
            "time": list(times),
            "wind_speed_10m": list(wind),
            "rain": list(rain),
            "showers": list(showers),
            "snowfall": list(snow),
        }
    }


class FakeResponse:
    def __init__(self, payload, status_code=200):
        self._payload = payload
        self.status_code = status_code

    def json(self):
        if isinstance(self._payload, Exception):
            raise self._payload
        return self._payload


class FakeSession:
    def __init__(self, payload=None, factory=None):
        self.payload = payload
        self.factory = factory
        self.calls = []

    def get(self, url, params=None, timeout=None):
        self.calls.append({"url": url, "params": params, "timeout": timeout})
        payload = self.factory(params) if self.factory else self.payload
        if isinstance(payload, Exception):
            raise payload
        if isinstance(payload, FakeResponse):
            return payload
        return FakeResponse(payload)


class OpenMeteoTests(SimpleTestCase):
    def test_empty_points_make_no_request(self):
        session = FakeSession(payload=location())
        client = OpenMeteoClient(session=session)
        self.assertEqual(client.samples_for([]), [])
        self.assertEqual(session.calls, [])

    def test_single_location_response(self):
        session = FakeSession(
            payload=location(wind=(12.34,), rain=(0.1,), showers=(0.05,), snow=(0.11,))
        )
        client = OpenMeteoClient(session=session)
        samples = client.samples_for([(-87.6298, 41.8781, AT)])
        self.assertEqual(samples, [WeatherSample(wind_mph=12.3, rain_in_hr=0.15, snow_in_hr=0.11)])

    def test_multiple_locations_match_request_order(self):
        session = FakeSession(
            payload=[location(wind=(5.0,)), location(wind=(15.0,))]
        )
        client = OpenMeteoClient(session=session)
        samples = client.samples_for(
            [(-87.6, 41.8, AT), (-96.7, 32.7, AT)]
        )
        self.assertEqual([s.wind_mph for s in samples], [5.0, 15.0])

    def test_eta_is_floored_to_containing_hour(self):
        late = datetime(2026, 12, 16, 8, 59, 59, tzinfo=timezone.utc)
        session = FakeSession(payload=location(wind=(9.0,)))
        client = OpenMeteoClient(session=session)
        self.assertEqual(client.samples_for([(0.0, 0.0, late)])[0].wind_mph, 9.0)

    def test_snowfall_is_used_as_returned_in_inches(self):
        # precipitation_unit=inch makes Open-Meteo return snowfall in inches.
        session = FakeSession(payload=location(snow=(0.11,)))
        client = OpenMeteoClient(session=session)
        self.assertEqual(client.samples_for([(0.0, 0.0, AT)])[0].snow_in_hr, 0.11)

    def test_request_params(self):
        session = FakeSession(payload=[location(), location()])
        client = OpenMeteoClient(session=session, base_url="https://example.test/v1")
        client.samples_for([(-87.6298, 41.8781, AT), (-96.797, 32.7767, AT)])
        call = session.calls[0]
        self.assertEqual(call["url"], "https://example.test/v1/forecast")
        params = call["params"]
        self.assertEqual(params["wind_speed_unit"], "mph")
        self.assertEqual(params["precipitation_unit"], "inch")
        self.assertEqual(params["timezone"], "UTC")
        self.assertEqual(params["hourly"], "wind_speed_10m,rain,showers,snowfall")
        self.assertEqual(params["start_hour"], HOUR)
        self.assertEqual(params["end_hour"], HOUR)
        self.assertEqual(len(params["latitude"].split(",")), 2)
        self.assertEqual(len(params["longitude"].split(",")), 2)

    def test_coordinates_are_chunked(self):
        def factory(params):
            count = len(params["latitude"].split(","))
            return [location(wind=(float(i),)) for i in range(count)]

        session = FakeSession(factory=factory)
        client = OpenMeteoClient(session=session, chunk_size=2)
        samples = client.samples_for(
            [(0.0, 0.0, AT), (1.0, 1.0, AT), (2.0, 2.0, AT)]
        )
        self.assertEqual(len(session.calls), 2)
        self.assertEqual(len(session.calls[0]["params"]["latitude"].split(",")), 2)
        self.assertEqual(len(session.calls[1]["params"]["latitude"].split(",")), 1)
        self.assertEqual(len(samples), 3)

    def test_same_coordinate_is_requested_once(self):
        two_hours = (HOUR, "2026-12-16T09:00")
        session = FakeSession(
            payload=location(
                wind=(1.0, 2.0), rain=(0.0, 0.0), showers=(0.0, 0.0), snow=(0.0, 0.0), times=two_hours
            )
        )
        client = OpenMeteoClient(session=session)
        samples = client.samples_for(
            [
                (0.0, 0.0, datetime(2026, 12, 16, 8, 5, tzinfo=timezone.utc)),
                (0.0, 0.0, datetime(2026, 12, 16, 9, 5, tzinfo=timezone.utc)),
            ]
        )
        self.assertEqual([s.wind_mph for s in samples], [1.0, 2.0])
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(len(session.calls[0]["params"]["latitude"].split(",")), 1)

    def test_hour_cache_persists_across_calls(self):
        session = FakeSession(payload=location())
        client = OpenMeteoClient(session=session)
        client.samples_for([(0.0, 0.0, AT)])
        client.samples_for([(0.0, 0.0, AT)])
        self.assertEqual(len(session.calls), 1)

    def test_http_error_raises_upstream_error(self):
        session = FakeSession(payload=FakeResponse({}, status_code=500))
        client = OpenMeteoClient(session=session)
        with self.assertRaises(UpstreamError):
            client.samples_for([(0.0, 0.0, AT)])

    def test_error_payload_raises_with_reason(self):
        session = FakeSession(
            payload=FakeResponse(
                {"error": True, "reason": "bad hourly variable"}, status_code=400
            )
        )
        client = OpenMeteoClient(session=session)
        with self.assertRaisesMessage(UpstreamError, "bad hourly variable"):
            client.samples_for([(0.0, 0.0, AT)])

    def test_request_exception_raises_upstream_error(self):
        session = FakeSession(payload=requests.ConnectionError("network down"))
        client = OpenMeteoClient(session=session)
        with self.assertRaises(UpstreamError):
            client.samples_for([(0.0, 0.0, AT)])

    def test_invalid_json_raises_upstream_error(self):
        session = FakeSession(payload=FakeResponse(ValueError("not json")))
        client = OpenMeteoClient(session=session)
        with self.assertRaises(UpstreamError):
            client.samples_for([(0.0, 0.0, AT)])

    def test_missing_hour_raises_upstream_error(self):
        session = FakeSession(payload=location(times=("2026-12-16T07:00",)))
        client = OpenMeteoClient(session=session)
        with self.assertRaises(UpstreamError):
            client.samples_for([(0.0, 0.0, AT)])

    def test_naive_datetime_raises_value_error(self):
        session = FakeSession(payload=location())
        client = OpenMeteoClient(session=session)
        with self.assertRaises(ValueError):
            client.samples_for([(0.0, 0.0, datetime(2026, 12, 16, 8, 0))])
        self.assertEqual(session.calls, [])

    def test_non_positive_chunk_size_raises(self):
        with self.assertRaises(ValueError):
            OpenMeteoClient(session=FakeSession(), chunk_size=0)
