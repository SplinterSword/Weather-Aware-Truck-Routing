"""Unit tests for the risk engine (PDF thresholds + load rules)."""

from django.test import SimpleTestCase

from routing.clients.open_meteo import WeatherSample
from routing.services.risk import assess


def weather(wind=0.0, rain=0.0, snow=0.0):
    return WeatherSample(wind_mph=wind, rain_in_hr=rain, snow_in_hr=snow)


class RiskThresholdTests(SimpleTestCase):
    def assertRisk(self, expected, wind=0.0, rain=0.0, snow=0.0, load=0.0):
        self.assertEqual(assess(weather(wind, rain, snow), load).risk, expected)

    def test_wind_boundaries(self):
        cases = [
            (24.9, "low"),
            (25, "moderate"),
            (34.9, "moderate"),
            (35, "high"),
            (44.9, "high"),
            (45, "severe"),
            (54.9, "severe"),
            (55, "no_travel"),
        ]
        for value, expected in cases:
            with self.subTest(wind=value):
                self.assertRisk(expected, wind=value)

    def test_rain_boundaries(self):
        cases = [
            (0.09, "low"),
            (0.10, "moderate"),
            (0.249, "moderate"),
            (0.25, "high"),
            (0.499, "high"),
            (0.50, "severe"),
            (1.00, "severe"),
            (1.01, "no_travel"),
        ]
        for value, expected in cases:
            with self.subTest(rain=value):
                self.assertRisk(expected, rain=value)

    def test_snow_boundaries(self):
        cases = [
            (0.49, "low"),
            (0.5, "moderate"),
            (0.99, "moderate"),
            (1.0, "high"),
            (1.99, "high"),
            (2.0, "severe"),
            (3.0, "severe"),
            (3.01, "no_travel"),
        ]
        for value, expected in cases:
            with self.subTest(snow=value):
                self.assertRisk(expected, snow=value)

    def test_worst_hazard_wins(self):
        self.assertRisk("high", wind=30, rain=0.3)
        self.assertRisk("severe", rain=0.6, snow=2.5)
        self.assertRisk("no_travel", wind=20, snow=3.5)


class LoadRuleTests(SimpleTestCase):
    def test_wind_55_is_no_travel_for_any_load(self):
        for load in (0, 10_000, 80_000):
            with self.subTest(load=load):
                self.assertEqual(assess(weather(wind=55), load).risk, "no_travel")

    def test_45_to_54_mph_over_30k_is_no_travel(self):
        self.assertEqual(assess(weather(wind=45), 30_000).risk, "severe")
        self.assertEqual(assess(weather(wind=45), 30_001).risk, "no_travel")
        self.assertEqual(assess(weather(wind=54.9), 80_000).risk, "no_travel")

    def test_35_to_44_mph_over_40k_is_severe(self):
        self.assertEqual(assess(weather(wind=35), 40_000).risk, "high")
        self.assertEqual(assess(weather(wind=35), 40_001).risk, "severe")
        self.assertEqual(assess(weather(wind=44.9), 40_001).risk, "severe")

    def test_load_rules_never_downgrade(self):
        self.assertEqual(assess(weather(wind=40, snow=3.5), 45_000).risk, "no_travel")
        self.assertEqual(assess(weather(wind=45, rain=1.2), 80_000).risk, "no_travel")

    def test_load_escalation_reason_mentions_load(self):
        self.assertIn("45,000 lb", assess(weather(wind=40), 45_000).reason)
        self.assertIn("38,000 lb", assess(weather(wind=48), 38_000).reason)


class ReasonTests(SimpleTestCase):
    def test_low_risk_reason(self):
        self.assertEqual(
            assess(weather(), 0).reason, "Conditions within safe limits"
        )

    def test_wind_reason(self):
        self.assertEqual(assess(weather(wind=57), 0).reason, "Wind 57 mph")

    def test_rain_reason(self):
        self.assertEqual(assess(weather(rain=0.6), 0).reason, "Rain 0.6 in/hr")

    def test_snow_reason(self):
        self.assertEqual(assess(weather(snow=1.5), 0).reason, "Snow 1.5 in/hr")

    def test_no_travel_from_snow_keeps_snow_reason_under_load_rule(self):
        # Wind 40 + 45k lb would be severe, but snow is already no-travel.
        self.assertEqual(
            assess(weather(wind=40, snow=3.5), 45_000).reason, "Snow 3.5 in/hr"
        )
