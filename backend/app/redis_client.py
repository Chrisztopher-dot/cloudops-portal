import json
import time
from collections import defaultdict
from typing import Any

from redis.asyncio import Redis

from app.config import settings


class CacheAndRateLimiter:
    """Async Redis client with graceful in-memory fallback for tests/local runs."""

    def __init__(self) -> None:
        self._redis: Redis | None = None
        self._memory_cache: dict[str, tuple[float, str]] = {}
        self._memory_rate: dict[str, list[float]] = defaultdict(list)

    async def connect(self) -> None:
        try:
            client = Redis.from_url(settings.redis_url, decode_responses=True, socket_connect_timeout=1.5)
            await client.ping()
            self._redis = client
        except Exception:
            self._redis = None

    async def close(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()
            self._redis = None

    @property
    def connected(self) -> bool:
        return self._redis is not None

    async def get_json(self, key: str) -> Any | None:
        if self._redis is not None:
            try:
                raw = await self._redis.get(key)
                return json.loads(raw) if raw else None
            except Exception:
                pass
        entry = self._memory_cache.get(key)
        if not entry:
            return None
        expires_at, raw = entry
        if time.time() > expires_at:
            self._memory_cache.pop(key, None)
            return None
        return json.loads(raw)

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 30) -> None:
        raw = json.dumps(value, default=str)
        if self._redis is not None:
            try:
                await self._redis.setex(key, ttl_seconds, raw)
                return
            except Exception:
                pass
        self._memory_cache[key] = (time.time() + ttl_seconds, raw)

    async def delete(self, key: str) -> None:
        if self._redis is not None:
            try:
                await self._redis.delete(key)
            except Exception:
                pass
        self._memory_cache.pop(key, None)

    async def check_rate_limit(self, identifier: str, limit: int, window_seconds: int = 60) -> tuple[bool, int]:
        now = time.time()
        key = f"ratelimit:{identifier}"
        if self._redis is not None:
            try:
                pipe = self._redis.pipeline()
                pipe.zremrangebyscore(key, 0, now - window_seconds)
                pipe.zadd(key, {f"{now}": now})
                pipe.zcard(key)
                pipe.expire(key, window_seconds)
                results = await pipe.execute()
                count = int(results[2])
                return count <= limit, max(0, limit - count)
            except Exception:
                pass

        timestamps = [t for t in self._memory_rate[key] if t > now - window_seconds]
        timestamps.append(now)
        self._memory_rate[key] = timestamps
        count = len(timestamps)
        return count <= limit, max(0, limit - count)


cache_client = CacheAndRateLimiter()
