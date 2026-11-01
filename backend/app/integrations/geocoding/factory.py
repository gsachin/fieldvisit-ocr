from __future__ import annotations

from app.config import Settings
from app.integrations.geocoding.base import Geocoder
from app.integrations.geocoding.nominatim import NominatimGeocoder
from app.integrations.geocoding.null import NullGeocoder


def build_geocoder(settings: Settings) -> Geocoder:
    if settings.geocoder_provider == "nominatim":
        return NominatimGeocoder(settings.geocoder_user_agent)
    return NullGeocoder()
