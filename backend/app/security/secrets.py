from __future__ import annotations

import json
from typing import Any, Mapping, Protocol


class SecretProvider(Protocol):
    def get_secret(self, name: str) -> str:
        """Resolve a named application secret. Never log or return the value from an API."""


class DevelopmentSecretProvider:
    """Test/local fallback. Values are supplied by configuration only."""

    def __init__(self, values: Mapping[str, str]) -> None:
        self._values = dict(values)

    def get_secret(self, name: str) -> str:
        if name not in self._values:
            raise RuntimeError("Required secret is not configured.")
        value = self._values[name]
        if not value:
            raise RuntimeError("Required secret is not configured.")
        return value


class ManagedSecretProvider:
    """AWS Secrets Manager adapter for a JSON secret bundle.

    ``secrets_configuration_uri`` is the secret ARN or name. The secret value
    must be a JSON object keyed by the names used by ``HmacKeyring`` (for
    example ``hmac/hmac-prod-v2``). Values are cached for the process lifetime;
    rotation happens through a deployment rollout, as required by the
    production control book.
    """

    def __init__(
        self,
        configuration_uri: str,
        client: Any | None = None,
        region_name: str | None = None,
    ) -> None:
        if not configuration_uri:
            raise RuntimeError("Managed secret configuration is missing.")
        self.configuration_uri = configuration_uri
        self._client = client
        # Cleanup (ex-#27): pin the region explicitly (same setting as S3)
        # instead of depending on ambient AWS env/config on the pod.
        self.region_name = region_name
        self._values: dict[str, str] | None = None

    def _load(self) -> dict[str, str]:
        if self._client is None:
            import boto3

            self._client = boto3.client("secretsmanager", region_name=self.region_name)
        response = self._client.get_secret_value(SecretId=self.configuration_uri)
        raw = response.get("SecretString")
        if not isinstance(raw, str) or not raw.strip():
            raise RuntimeError("Managed secret value is empty.")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise RuntimeError("Managed secret value is not valid JSON.") from exc
        if not isinstance(payload, dict):
            raise RuntimeError("Managed secret value must be a JSON object.")
        values = {
            str(key): str(value)
            for key, value in payload.items()
            if isinstance(value, str) and value
        }
        if not values:
            raise RuntimeError("Managed secret bundle has no usable values.")
        return values

    def get_secret(self, name: str) -> str:
        if self._values is None:
            self._values = self._load()
        value = self._values.get(name)
        if not value:
            raise RuntimeError("Required secret is not configured.")
        return value


class HmacKeyring:
    def __init__(
        self,
        provider: SecretProvider,
        active_key_id: str,
        previous_key_ids: tuple[str, ...] = (),
    ) -> None:
        if not active_key_id:
            raise RuntimeError("HMAC active key ID is required.")
        self.provider = provider
        self.active_key_id = active_key_id
        self.previous_key_ids = tuple(previous_key_ids)

    def secret_for(self, key_id: str) -> str:
        if key_id == self.active_key_id:
            name = f"hmac/{key_id}"
        elif key_id in self.previous_key_ids:
            name = f"hmac/{key_id}"
        else:
            raise RuntimeError("HMAC key ID is not in the rotation window.")
        return self.provider.get_secret(name)

    def ids_for_verification(self) -> tuple[str, ...]:
        return (self.active_key_id, *self.previous_key_ids)


class DeliveryKeyring:
    """Encryption keys for verification codes in transit to the customer (D-04).

    Deliberately separate from the HMAC keyring: HMAC keys prove a code
    without revealing it, delivery keys encrypt a code only so the SMS
    dispatcher can hand the plaintext to the provider at send time.
    """

    def __init__(
        self,
        provider: SecretProvider,
        active_key_id: str,
        previous_key_ids: tuple[str, ...] = (),
    ) -> None:
        if not active_key_id:
            raise RuntimeError("Verification delivery key ID is required.")
        self.provider = provider
        self.active_key_id = active_key_id
        self.previous_key_ids = tuple(previous_key_ids)

    def secret_for(self, key_id: str) -> str:
        if key_id == self.active_key_id or key_id in self.previous_key_ids:
            return self.provider.get_secret(f"verification-delivery/{key_id}")
        raise RuntimeError("Verification delivery key ID is not in the rotation window.")


def build_delivery_keyring(settings) -> DeliveryKeyring:
    active_key_id = getattr(settings, "verification_delivery_key_id", "") or ""
    previous: dict[str, str] = {}
    for entry in str(getattr(settings, "verification_delivery_previous_secrets", "")).split(","):
        if "=" not in entry:
            continue
        key_id, secret = entry.split("=", 1)
        if key_id.strip() and secret:
            previous[key_id.strip()] = secret
    if getattr(settings, "secrets_provider", "dev") == "managed":
        provider: SecretProvider = ManagedSecretProvider(
            settings.secrets_configuration_uri,
            region_name=getattr(settings, "s3_region", None),
        )
    else:
        values = {
            f"verification-delivery/{active_key_id}": getattr(
                settings, "verification_delivery_secret", ""
            )
        }
        for key_id, secret in previous.items():
            values[f"verification-delivery/{key_id}"] = secret
        provider = DevelopmentSecretProvider(values)
    return DeliveryKeyring(provider, active_key_id, tuple(previous.keys()))


def probe_managed_secrets(settings) -> None:
    """Fail fast at startup if the managed bundle cannot serve every key.

    Without this, a bad ARN/permissions/region surfaces only at the first
    customer verification - the worst possible moment (cleanup ex-#27).
    """

    if getattr(settings, "secrets_provider", None) != "managed":
        return
    keyring = build_hmac_keyring(settings)
    for key_id in keyring.ids_for_verification():
        keyring.secret_for(key_id)
    # Customer-mode delivery also fails at the first completion if the bundle
    # lacks the delivery key; probe it with the same fail-fast rule.
    if getattr(settings, "verification_expose_code", True) is False:
        delivery = build_delivery_keyring(settings)
        delivery.secret_for(delivery.active_key_id)


def build_hmac_keyring(settings) -> HmacKeyring:
    if settings.secrets_provider == "managed":
        provider: SecretProvider = ManagedSecretProvider(
            settings.secrets_configuration_uri,
            region_name=getattr(settings, "s3_region", None),
        )
    else:
        values = {
            f"hmac/{settings.hmac_active_key_id}": settings.hmac_active_secret,
        }
        for entry in settings.hmac_previous_secrets.split(","):
            if "=" not in entry:
                continue
            key_id, secret = entry.split("=", 1)
            if key_id.strip() and secret:
                values[f"hmac/{key_id.strip()}"] = secret
        provider = DevelopmentSecretProvider(values)
    return HmacKeyring(
        provider,
        settings.hmac_active_key_id,
        settings.hmac_previous_key_id_set,
    )
