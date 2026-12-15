"""Route recommendation following the assessment's priority order.

PDF order: fewest severe miles -> fewest high miles -> lowest average risk
-> shortest travel time. No-travel miles rank ahead of severe miles (a route
you cannot drive should never win); then the PDF order applies.
"""

from typing import Any


def _rank_key(route: dict[str, Any]) -> tuple:
    summary = route["summary"]
    risk_miles = summary["risk_miles"]
    return (
        risk_miles["no_travel"],
        risk_miles["severe"],
        risk_miles["high"],
        summary["average_risk"],
        summary["duration_min"],
    )


def _reason(route: dict[str, Any]) -> str:
    summary = route["summary"]
    risk_miles = summary["risk_miles"]
    concerns = [
        f"{risk_miles[level]:g} mi {label}"
        for level, label in (
            ("no_travel", "no-travel"),
            ("severe", "severe"),
            ("high", "high"),
        )
        if risk_miles[level]
    ]
    detail = ", ".join(concerns) or "no high, severe or no-travel miles"
    return (
        f"Lowest weather risk: {detail}; average risk "
        f"{summary['average_risk']:.2f}, {summary['duration_min']} min travel time"
    )


def recommend(routes: list[dict[str, Any]]) -> tuple[str, str]:
    """Return (recommended route id, human-readable reason)."""
    if not routes:
        raise ValueError("recommend() needs at least one route")
    best = min(routes, key=_rank_key)
    return best["id"], _reason(best)
