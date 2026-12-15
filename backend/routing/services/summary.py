"""Route summary metrics derived from the 10-mile checkpoint set."""

from typing import Any

RISK_LEVELS = ("low", "moderate", "high", "severe", "no_travel")

# Aggregation weights matching the frontend fixture. No-travel scores like
# severe; the recommendation ranks no-travel miles separately.
RISK_SCORE = {
    "low": 0.0,
    "moderate": 0.33,
    "high": 0.66,
    "severe": 1.0,
    "no_travel": 1.0,
}


def summarize(
    checkpoints: list[dict[str, Any]], distance_mi: float
) -> tuple[dict[str, float], float]:
    """Return (risk miles per level, average risk score).

    Each checkpoint owns the road from the previous checkpoint to its own
    mile; the last checkpoint also owns the tail to ``distance_mi`` so the
    risk miles add up to the route distance.
    """
    risk_miles = {level: 0.0 for level in RISK_LEVELS}
    if not checkpoints:
        return risk_miles, 0.0

    previous_mile = 0.0
    for checkpoint in checkpoints:
        mile = float(checkpoint["mile"])
        risk_miles[checkpoint["risk"]] += max(0.0, mile - previous_mile)
        previous_mile = mile
    risk_miles[checkpoints[-1]["risk"]] += max(0.0, float(distance_mi) - previous_mile)

    average_risk = sum(RISK_SCORE[c["risk"]] for c in checkpoints) / len(checkpoints)
    return (
        {level: round(value, 1) for level, value in risk_miles.items()},
        round(average_risk, 3),
    )
