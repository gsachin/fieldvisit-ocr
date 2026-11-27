from __future__ import annotations

import threading
import time
from collections import defaultdict
from typing import Callable

from fastapi import HTTPException, status


class _SlidingWindow:
    """Thread-safe sliding-window counter shared by the sync and async APIs."""

    def __init__(
        self,
        limit: int,
        window_seconds: float,
        clock: Callable[[], float],
    ) -> None:
        self.limit = max(1, limit)
        self.window_seconds = window_seconds
        self._clock = clock
        self._events: dict[str, list[float]] = defaultdict(list)
        self._lock = threading.Lock()
        self._last_cleanup = clock()

    def hit(self, key: str) -> int | None:
        """Record an attempt. Return retry-after seconds when the window is full."""
        now = self._clock()
        with self._lock:
            cutoff = now - self.window_seconds
            bucket = [stamp for stamp in self._events.get(key, []) if stamp >= cutoff]

            if len(bucket) >= self.limit:
                return max(1, int(self.window_seconds - (now - bucket[0])) + 1)

            bucket.append(now)
            self._events[key] = bucket

            # Keep the dict from growing without bound on a long-lived process.
            if now - self._last_cleanup > self.window_seconds * 2:
                self._last_cleanup = now
                for stale_key in list(self._events):
                    if not any(stamp >= cutoff for stamp in self._events[stale_key]):
                        del self._events[stale_key]
            return None


class RateLimiter:
    """In-memory sliding-window limiter for a single API process.

    For multiple workers or replicas, move the counters to Redis.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = max(1, limit)
        self.window_seconds = window_seconds
        self._window = _SlidingWindow(limit, window_seconds, clock)

    async def check(self, key: str) -> None:
        retry_after = self._window.hit(key)
        if retry_after is not None:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded.",
                headers={"Retry-After": str(retry_after)},
            )


class SyncRateLimiter:
    """Synchronous limiter for sync endpoints.

    Callers decide how to surface the limit; the verification route raises a
    problem response with ``Retry-After``.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.limit = max(1, limit)
        self.window_seconds = window_seconds
        self._window = _SlidingWindow(limit, window_seconds, clock)

    def hit(self, key: str) -> int | None:
        """Record an attempt. Return retry-after seconds when the window is full."""
        return self._window.hit(key)
