"""Unit tests for the corridor forecast grid (fake weather client)."""

from collections import Counter
from datetime import datetime, timedelta, timezone

from django.test import SimpleTestCase

from routing.clients.open_meteo import WeatherSample
from routing.services.forecast import build_forecast

DEPARTURE = datetime(2026, 12, 16, 8, 0, tzinfo=timezone.utc)
# 1 degree of longitude at the equator; the service rescales to distance_mi.
LINE = [[-100.0, 0.0], [-99.0, 0.0]]


class FakeWeather:
    def __init__(self, sample=None, factory=None):
        self.sample = sample or WeatherSample(wind_mph=10.0, rain_in_hr=0.0, snow_in_hr=0.0)
        self.factory = factory
        self.calls = []

    def samples_for(self, points):
        self.calls.append(list(points))
        if self.factory:
            return [self.factory(point) for point in points]
        return [self.sample for _ in points]


class ForecastGridTests(SimpleTestCase):
    def test_grid_shape_and_cell_keys(self):
        weather = FakeWeather()
        cells = build_forecast(LINE, 100, DEPARTURE, 0, weather)["cells"]

        # 5 corridor points (origin, 25/50/75 mi, destination) x 49 hours.
        self.assertEqual(len(cells), 5 * 49)
        self.assertEqual(
            set(cells[0]), {"hour", "lng", "lat", "intensity", "risk"}
        )
        self.assertEqual(
            Counter(cell["hour"] for cell in cells),
            {hour: 5 for hour in range(49)},
        )

    def test_cells_are_hour_major(self):
        cells = build_forecast(LINE, 100, DEPARTURE, 0, FakeWeather())["cells"]
        self.assertEqual({cell["hour"] for cell in cells[:5]}, {0})
        self.assertEqual({cell["hour"] for cell in cells[5:10]}, {1})

    def test_moment_window_spans_departure_to_48_hours(self):
        weather = FakeWeather()
        build_forecast(LINE, 100, DEPARTURE, 0, weather)
        moments = weather.calls[0]

        self.assertEqual(len(moments), 5 * 49)
        self.assertEqual(moments[0][2], DEPARTURE)
        self.assertEqual(moments[-1][2], DEPARTURE + timedelta(hours=48))
        self.assertEqual(sum(1 for moment in moments if moment[0] == -100.0), 49)

    def test_corridor_geometry_for_hour_zero(self):
        cells = build_forecast(LINE, 100, DEPARTURE, 0, FakeWeather())["cells"]
        hour_zero = [cell for cell in cells if cell["hour"] == 0]
        self.assertEqual(
            [cell["lng"] for cell in hour_zero],
            [-100.0, -99.75, -99.5, -99.25, -99.0],
        )

    def test_intensity_cases(self):
        cases = [
            (WeatherSample(0.0, 0.0, 0.0), 0.05),
            (WeatherSample(27.5, 0.0, 0.0), 0.5),
            (WeatherSample(60.0, 0.0, 0.0), 1.0),
            (WeatherSample(0.0, 0.5, 0.0), 0.5),
            (WeatherSample(0.0, 0.0, 1.5), 0.5),
            # Worst hazard wins: rain 0.8 beats wind 20/55.
            (WeatherSample(20.0, 0.8, 0.0), 0.8),
        ]
        for sample, expected in cases:
            with self.subTest(sample=sample):
                cells = build_forecast(
                    LINE, 100, DEPARTURE, 0, FakeWeather(sample)
                )["cells"]
                self.assertEqual(cells[0]["intensity"], expected)

    def test_risk_uses_pdf_rules_and_load(self):
        cases = [
            (WeatherSample(60.0, 0.0, 0.0), 0, "no_travel"),
            (WeatherSample(40.0, 0.0, 0.0), 45_000, "severe"),
            (WeatherSample(40.0, 0.0, 0.0), 10_000, "high"),
        ]
        for sample, load, expected in cases:
            with self.subTest(sample=sample, load=load):
                cells = build_forecast(
                    LINE, 100, DEPARTURE, load, FakeWeather(sample)
                )["cells"]
                self.assertEqual({cell["risk"] for cell in cells}, {expected})

    def test_short_route_still_has_both_endpoints(self):
        cells = build_forecast(
            [[-100.0, 0.0], [-99.9, 0.0]], 9.9, DEPARTURE, 0, FakeWeather()
        )["cells"]
        self.assertEqual(len(cells), 2 * 49)

    def test_degenerate_inputs_return_empty_without_calling_weather(self):
        weather = FakeWeather()
        for geometry, distance in (([], 100), ([[0.0, 0.0]], 100), (LINE, 0)):
            with self.subTest(geometry=geometry, distance=distance):
                self.assertEqual(
                    build_forecast(geometry, distance, DEPARTURE, 0, weather),
                    {"cells": []},
                )
        self.assertEqual(weather.calls, [])

    def test_cell_coordinates_are_rounded(self):
        geometry = [[-100.123456, 0.987654], [-99.123456, 1.987654]]
        cells = build_forecast(geometry, 100, DEPARTURE, 0, FakeWeather())["cells"]
        for cell in cells:
            self.assertEqual(cell["lng"], round(cell["lng"], 4))
            self.assertEqual(cell["lat"], round(cell["lat"], 4))
