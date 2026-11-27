from __future__ import annotations

from typing import Mapping, Protocol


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
    """Vendor-neutral production adapter contract.

    The concrete adapter resolves by configuration URI and workload identity.
    It must implement get_secret(name), rotate during process lifetime only
    through a deployment rollout, and expose no secret value to callers.
    """

    def __init__(self, configuration_uri: str) -> None:
        if not configuration_uri:
            raise RuntimeError("Managed secret configuration is missing.")
        self.configuration_uri = configuration_uri

    def get_secret(self, name: str) -> str:
        raise RuntimeError(
            "Managed secret provider adapter is not installed for this runtime."
        )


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


def build_hmac_keyring(settings) -> HmacKeyring:
    if settings.secrets_provider == "managed":
        provider: SecretProvider = ManagedSecretProvider(settings.secrets_configuration_uri)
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
