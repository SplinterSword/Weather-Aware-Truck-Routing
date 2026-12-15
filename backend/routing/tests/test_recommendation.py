"""Unit tests for route recommendation ranking and reason text."""

from django.test import SimpleTestCase

from routing.services.recommendation import recommend


def route(route_id, duration=800, severe=0, high=0, average=0.0, no_travel=0):
    return {
        "id": route_id,
        "label": route_id.upper(),
        "summary": {
            "duration_min": duration,
            "average_risk": average,
            "risk_miles": {
                "low": 0.0,
                "moderate": 0.0,
                "high": high,
                "severe": severe,
                "no_travel": no_travel,
            },
        },
    }


class RecommendTests(SimpleTestCase):
    def test_fewest_severe_miles_wins_before_time(self):
        best, _ = recommend([route("a", duration=700, severe=10), route("b", duration=900)])
        self.assertEqual(best, "b")

    def test_fewest_high_miles_breaks_severe_tie(self):
        best, _ = recommend([route("a", high=20), route("b", high=5, duration=900)])
        self.assertEqual(best, "b")

    def test_lowest_average_risk_breaks_high_tie(self):
        best, _ = recommend([route("a", average=0.5), route("b", average=0.2, duration=900)])
        self.assertEqual(best, "b")

    def test_shortest_time_breaks_average_risk_tie(self):
        best, _ = recommend([route("a", duration=900), route("b", duration=800)])
        self.assertEqual(best, "b")

    def test_no_travel_outranks_severe(self):
        best, _ = recommend(
            [
                route("a", severe=0, no_travel=10),
                route("b", severe=5, duration=900),
            ]
        )
        self.assertEqual(best, "b")

    def test_single_route(self):
        best, reason = recommend([route("only")])
        self.assertEqual(best, "only")
        self.assertIn("average risk", reason)

    def test_empty_routes_raise(self):
        with self.assertRaises(ValueError):
            recommend([])

    def test_reason_mentions_risk(self):
        _, reason = recommend([route("a", severe=12, high=3, average=0.4)])
        self.assertIn("12 mi severe", reason)
        self.assertIn("3 mi high", reason)
        self.assertIn("0.40", reason)

    def test_reason_without_concerns(self):
        _, reason = recommend([route("a")])
        self.assertIn("no high, severe or no-travel miles", reason)

    def test_equal_worst_level_uses_tie_message(self):
        best, reason = recommend([route("a", duration=900), route("b", duration=800)])
        self.assertEqual(best, "b")
        self.assertIn("same worst weather risk (low)", reason)
        self.assertIn("B is recommended", reason)
        self.assertNotIn("fastest", reason.lower())

    def test_tie_message_does_not_hide_severe_mile_differences(self):
        best, reason = recommend([route("a", severe=20), route("b", severe=5)])
        self.assertEqual(best, "b")
        self.assertIn("same worst weather risk (severe)", reason)

    def test_no_high_risk_message_for_mixed_low_moderate(self):
        moderate = route("a")
        moderate["summary"]["risk_miles"]["moderate"] = 10
        moderate["summary"]["average_risk"] = 0.1
        best, reason = recommend([moderate, route("b", duration=900)])
        # Lower average risk wins over the faster route.
        self.assertEqual(best, "b")
        self.assertIn("No route has high-risk weather", reason)

    def test_high_risk_keeps_detailed_reason(self):
        _, reason = recommend(
            [route("a", severe=12, high=3), route("b", high=5)]
        )
        self.assertIn("Lowest weather risk:", reason)
        self.assertIn("5 mi high", reason)
        self.assertNotIn("same worst weather risk", reason)
