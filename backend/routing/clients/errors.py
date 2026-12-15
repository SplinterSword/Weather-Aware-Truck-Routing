"""Typed errors raised by routing clients.

These are mapped to HTTP responses at the API layer:
- ``LocationNotFound`` -> 400 (the user entered a place we cannot resolve)
- ``UpstreamError`` -> 502 (a third-party API failed or is misconfigured)
"""


class LocationNotFound(Exception):
    """A place label could not be geocoded."""


class UpstreamError(Exception):
    """An upstream API call failed, returned an error, or is unconfigured."""
