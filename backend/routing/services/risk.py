"""Weather and load risk classification (the assessment's risk rules).

Thresholds (PDF):
         Low      Moderate   High       Severe    No Travel
Wind     <25      25-34      35-44      45-54     >=55 mph
Rain     <0.10    0.10-0.25  0.25-0.50  0.50-1.00 >1.00 in/hr
Snow     <0.5     0.5-1.0    1.0-2.0    2.0-3.0   >3.0 in/hr

Overlapping table endpoints are resolved with the lower bound inclusive
(0.25 in/hr is High, exactly 1.00 in/hr is Severe, 3.0 in/hr is Severe),
matching the frontend fixture and the ">1.00"/">3.0" No Travel wording.

Load rules:
- wind >= 55 mph                 -> No Travel for any load
- wind 45-54 mph and > 30,000 lb  -> No Travel
- wind 35-44 mph and > 40,000 lb  -> Severe
Load rules only ever escalate; an existing No Travel (e.g. from snow) is
never downgraded.
"""

from dataclasses import dataclass
from typing import Literal

from ..clients.open_meteo import WeatherSample

RiskLevel = Literal["low", "moderate", "high", "severe", "no_travel"]

_SEVERITY: dict[RiskLevel, int] = {
    "low": 0,
    "moderate": 1,
    "high": 2,
    "severe": 3,
    "no_travel": 4,
}


@dataclass(frozen=True)
class RiskAssessment:
    risk: RiskLevel
    reason: str


def _worst(first: RiskLevel, second: RiskLevel) -> RiskLevel:
    return first if _SEVERITY[first] >= _SEVERITY[second] else second


def _wind_risk(mph: float) -> RiskLevel:
    if mph >= 55:
        return "no_travel"
    if mph >= 45:
        return "severe"
    if mph >= 35:
        return "high"
    if mph >= 25:
        return "moderate"
    return "low"


def _rain_risk(in_hr: float) -> RiskLevel:
    if in_hr > 1.0:
        return "no_travel"
    if in_hr >= 0.5:
        return "severe"
    if in_hr >= 0.25:
        return "high"
    if in_hr >= 0.10:
        return "moderate"
    return "low"


def _snow_risk(in_hr: float) -> RiskLevel:
    if in_hr > 3.0:
        return "no_travel"
    if in_hr >= 2.0:
        return "severe"
    if in_hr >= 1.0:
        return "high"
    if in_hr >= 0.5:
        return "moderate"
    return "low"


def _number(value: float) -> str:
    return f"{value:g}"


def _reason(hazards: list[tuple[RiskLevel, str]]) -> str:
    level, text = max(hazards, key=lambda item: _SEVERITY[item[0]])
    return "Conditions within safe limits" if level == "low" else text


def assess(weather: WeatherSample, load_weight_lb: float) -> RiskAssessment:
    wind = _wind_risk(weather.wind_mph)
    rain = _rain_risk(weather.rain_in_hr)
    snow = _snow_risk(weather.snow_in_hr)
    risk = _worst(_worst(wind, rain), snow)
    reason = _reason(
        [
            (wind, f"Wind {_number(weather.wind_mph)} mph"),
            (rain, f"Rain {_number(weather.rain_in_hr)} in/hr"),
            (snow, f"Snow {_number(weather.snow_in_hr)} in/hr"),
        ]
    )

    if 45 <= weather.wind_mph < 55 and load_weight_lb > 30_000:
        if risk != "no_travel":
            reason = f"Wind {_number(weather.wind_mph)} mph with {load_weight_lb:,.0f} lb load"
        risk = "no_travel"
    elif 35 <= weather.wind_mph < 45 and load_weight_lb > 40_000:
        if _SEVERITY[risk] < _SEVERITY["severe"]:
            reason = f"Wind {_number(weather.wind_mph)} mph with {load_weight_lb:,.0f} lb load"
            risk = "severe"

    return RiskAssessment(risk=risk, reason=reason)
