from __future__ import annotations

import asyncio
import time
from collections import defaultdict

from fastapi import HTTPException, status


class RateLimiter:
    """In-memory sliding-window limiter for a single API process.

    For multiple workers or replicas, move the counters to Redis.
    """

    def __init__(self, limit: int, window_seconds: float = 60.0) -> None:
        self.limit = max(1, limit)
        self.window_seconds = window_seconds
        self._events: dict[str, list[float]] = defaultdict(list)
        self._lock = asyncio.Lock()
        self._last_cleanup = time.monotonic()

    async def check(self, key: str) -> None:
        now = time.monotonic()
        async with self._lock:
            cutoff = now - self.window_seconds
            bucket = [stamp for stamp in self._events.get(key, []) if stamp >= cutoff]

            if len(bucket) >= self.limit:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded.",
                    headers={"Retry-After": str(retry_after)},
                )

            bucket.append(now)
            self._events[key] = bucket

            # Keep the dict from growing without bound on a long-lived process.
            if now - self._last_cleanup > self.window_seconds * 2:
                self._last_cleanup = now
                for stale_key in list(self._events):
                    if not any(stamp >= cutoff for stamp in self._events[stale_key]):
                        del self._events[stale_key]
