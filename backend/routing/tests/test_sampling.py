"""Unit tests for checkpoint sampling (pure logic, no network)."""

from datetime import datetime, timedelta, timezone

from django.test import SimpleTestCase

from routing.services.sampling import points_at_miles, sample_checkpoints

DEPARTURE = datetime(2026, 12, 16, 8, 0, tzinfo=timezone.utc)

# One degree of longitude at the equator is ~69.17 mi; the service rescales
# geometry length to the reported distance, so exact geometry mileage is not
# needed in assertions.
EQUATOR_LINE = [[-100.0, 0.0], [-99.0, 0.0]]


class SampleCheckpointsTests(SimpleTestCase):
    def test_ten_mile_interval_counts_and_miles(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 120, 10, DEPARTURE)
        self.assertEqual([p.mile for p in points], list(range(10, 100, 10)))

    def test_positions_interpolate_along_geometry(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 120, 10, DEPARTURE)
        # 10% along a line spanning 1 degree of longitude.
        self.assertAlmostEqual(points[0].lng, -99.9, places=6)
        self.assertAlmostEqual(points[0].lat, 0.0, places=6)
        # Last checkpoint (90 mi) is at 90%.
        self.assertAlmostEqual(points[-1].lng, -99.1, places=6)

    def test_mile_marks_scale_to_reported_distance(self):
        # Geometry is ~69.17 mi long, but the provider says 50 mi: the
        # halfway checkpoint must land halfway along the geometry.
        points = sample_checkpoints(EQUATOR_LINE, 50, 60, 25, DEPARTURE)
        self.assertEqual([p.mile for p in points], [25])
        self.assertAlmostEqual(points[0].lng, -99.5, places=6)

    def test_eta_is_proportional_to_mile(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 120, 10, DEPARTURE)
        self.assertEqual(points[0].eta, DEPARTURE + timedelta(minutes=12))
        self.assertEqual(points[-1].eta, DEPARTURE + timedelta(minutes=108))

    def test_eta_increases_monotonically(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 120, 10, DEPARTURE)
        self.assertEqual(
            [p.eta for p in points], sorted(p.eta for p in points)
        )

    def test_no_checkpoint_at_or_past_destination(self):
        points = sample_checkpoints(EQUATOR_LINE, 95, 120, 10, DEPARTURE)
        self.assertEqual(points[-1].mile, 90)
        self.assertTrue(all(p.mile < 95 for p in points))

    def test_interval_larger_than_distance_returns_nothing(self):
        self.assertEqual(sample_checkpoints(EQUATOR_LINE, 5, 10, 10, DEPARTURE), [])

    def test_two_segment_geometry_hits_the_corner(self):
        # Vertical line, equal segments: the 50-mile mark is the corner.
        geometry = [[0.0, 0.0], [0.0, 1.0], [0.0, 2.0]]
        points = sample_checkpoints(geometry, 100, 100, 50, DEPARTURE)
        self.assertEqual([p.mile for p in points], [50])
        self.assertAlmostEqual(points[0].lat, 1.0, places=6)
        self.assertAlmostEqual(points[0].lng, 0.0, places=6)

    def test_last_segment_interpolation(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 100, 33, DEPARTURE)
        self.assertEqual([p.mile for p in points], [33, 66, 99])
        self.assertAlmostEqual(points[-1].lng, -99.01, places=6)

    def test_coordinates_are_rounded(self):
        points = sample_checkpoints(EQUATOR_LINE, 100, 100, 33, DEPARTURE)
        for point in points:
            self.assertEqual(point.lng, round(point.lng, 6))
            self.assertEqual(point.lat, round(point.lat, 6))

    def test_degenerate_inputs_return_empty(self):
        self.assertEqual(sample_checkpoints([], 100, 100, 10, DEPARTURE), [])
        self.assertEqual(sample_checkpoints([[0, 0]], 100, 100, 10, DEPARTURE), [])
        self.assertEqual(
            sample_checkpoints([[0, 0], [0, 0]], 100, 100, 10, DEPARTURE), []
        )
        self.assertEqual(sample_checkpoints(EQUATOR_LINE, 0, 100, 10, DEPARTURE), [])
        self.assertEqual(
            sample_checkpoints(EQUATOR_LINE, 100, 0, 10, DEPARTURE), []
        )

    def test_non_positive_interval_raises(self):
        with self.assertRaises(ValueError):
            sample_checkpoints(EQUATOR_LINE, 100, 100, 0, DEPARTURE)


class PointsAtMilesTests(SimpleTestCase):
    def test_returns_mile_lng_lat_tuples(self):
        points = points_at_miles(EQUATOR_LINE, 100, 10)
        self.assertEqual([p[0] for p in points], list(range(10, 100, 10)))
        self.assertEqual(len(points[0]), 3)
        self.assertIsInstance(points[0][0], int)
        self.assertAlmostEqual(points[0][1], -99.9, places=6)
        self.assertAlmostEqual(points[0][2], 0.0, places=6)

    def test_mile_marks_scale_to_reported_distance(self):
        points = points_at_miles(EQUATOR_LINE, 50, 25)
        self.assertEqual(len(points), 1)
        self.assertEqual(points[0][0], 25)
        self.assertAlmostEqual(points[0][1], -99.5, places=6)

    def test_no_point_at_or_past_destination(self):
        points = points_at_miles(EQUATOR_LINE, 95, 10)
        self.assertEqual(points[-1][0], 90)

    def test_coordinates_are_rounded(self):
        for _, lng, lat in points_at_miles(EQUATOR_LINE, 100, 33):
            self.assertEqual(lng, round(lng, 6))
            self.assertEqual(lat, round(lat, 6))

    def test_degenerate_inputs_return_empty(self):
        self.assertEqual(points_at_miles([], 100, 10), [])
        self.assertEqual(points_at_miles([[0, 0]], 100, 10), [])
        self.assertEqual(points_at_miles([[0, 0], [0, 0]], 100, 10), [])
        self.assertEqual(points_at_miles(EQUATOR_LINE, 0, 10), [])

    def test_non_positive_interval_raises(self):
        with self.assertRaises(ValueError):
            points_at_miles(EQUATOR_LINE, 100, 0)
