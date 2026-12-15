"""Unit tests for route summary aggregation."""

from django.test import SimpleTestCase

from routing.services.summary import summarize


def checkpoint(mile, risk):
    return {"mile": mile, "risk": risk}


class SummarizeTests(SimpleTestCase):
    def test_risk_miles_include_tail(self):
        checkpoints = [
            checkpoint(10, "low"),
            checkpoint(20, "high"),
            checkpoint(30, "severe"),
        ]
        risk_miles, average = summarize(checkpoints, 35)
        self.assertEqual(
            risk_miles,
            {
                "low": 10.0,
                "moderate": 0.0,
                "high": 10.0,
                # 30 -> 35 tail belongs to the last checkpoint.
                "severe": 15.0,
                "no_travel": 0.0,
            },
        )
        self.assertAlmostEqual(average, (0 + 0.66 + 1.0) / 3, places=3)

    def test_risk_miles_sum_to_distance(self):
        checkpoints = [checkpoint(mile, "moderate") for mile in range(10, 100, 10)]
        risk_miles, _ = summarize(checkpoints, 95)
        self.assertAlmostEqual(sum(risk_miles.values()), 95.0)

    def test_first_checkpoint_owns_origin_segment(self):
        risk_miles, _ = summarize([checkpoint(10, "high")], 10)
        self.assertEqual(risk_miles["high"], 10.0)

    def test_no_travel_scores_like_severe(self):
        _, average = summarize([checkpoint(10, "no_travel")], 10)
        self.assertEqual(average, 1.0)

    def test_empty_checkpoints(self):
        risk_miles, average = summarize([], 500)
        self.assertEqual(average, 0.0)
        self.assertEqual(set(risk_miles.values()), {0.0})
        self.assertEqual(len(risk_miles), 5)

    def test_values_are_rounded(self):
        # 1/3 of 10 miles = 3.333...
        risk_miles, average = summarize(
            [checkpoint(3, "low"), checkpoint(6, "low"), checkpoint(10, "low")], 10
        )
        self.assertEqual(risk_miles["low"], 10.0)
        self.assertEqual(average, 0.0)
