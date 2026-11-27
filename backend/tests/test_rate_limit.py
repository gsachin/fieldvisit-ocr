from __future__ import annotations

from app.rate_limit import SyncRateLimiter


class FakeClock:
    def __init__(self) -> None:
        self.now = 1_000.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def test_sync_limiter_allows_limit_then_returns_retry_after() -> None:
    clock = FakeClock()
    limiter = SyncRateLimiter(2, 60, clock=clock)

    assert limiter.hit("ticket:1") is None
    assert limiter.hit("ticket:1") is None

    retry_after = limiter.hit("ticket:1")
    assert retry_after is not None
    assert 1 <= retry_after <= 61

    clock.advance(61)
    assert limiter.hit("ticket:1") is None


def test_sync_limiter_keeps_keys_independent() -> None:
    clock = FakeClock()
    limiter = SyncRateLimiter(1, 60, clock=clock)

    assert limiter.hit("actor:a") is None
    assert limiter.hit("actor:b") is None
    assert limiter.hit("actor:a") is not None
    assert limiter.hit("actor:b") is not None
