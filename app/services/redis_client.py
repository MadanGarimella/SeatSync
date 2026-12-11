import time
from typing import Optional
import redis

from app.config import get_settings
from app.logging_config import get_logger

settings = get_settings()
logger = get_logger("seatsync.redis")


class InMemoryRedisFallback:
    """Thread-safe-enough local fallback when Redis is unavailable in dev/test."""

    def __init__(self) -> None:
        self._store: dict[str, tuple[str, float]] = {}

    def _cleanup(self, key: str) -> None:
        item = self._store.get(key)
        if item and item[1] < time.time():
            del self._store[key]

    def set(self, key: str, value: str, ex: Optional[int] = None, nx: bool = False) -> bool:
        self._cleanup(key)
        if nx and key in self._store:
            return False
        expires_at = time.time() + ex if ex else float("inf")
        self._store[key] = (str(value), expires_at)
        return True

    def get(self, key: str) -> Optional[str]:
        self._cleanup(key)
        item = self._store.get(key)
        return item[0] if item else None

    def delete(self, key: str) -> int:
        return 1 if self._store.pop(key, None) is not None else 0

    def ttl(self, key: str) -> int:
        self._cleanup(key)
        item = self._store.get(key)
        if not item:
            return -2
        if item[1] == float("inf"):
            return -1
        return max(0, int(item[1] - time.time()))

    def incr(self, key: str) -> int:
        self._cleanup(key)
        val = int(self.get(key) or 0) + 1
        expires_at = self._store[key][1] if key in self._store else float("inf")
        self._store[key] = (str(val), expires_at)
        return val

    def expire(self, key: str, seconds: int) -> bool:
        if key in self._store:
            val, _ = self._store[key]
            self._store[key] = (val, time.time() + seconds)
            return True
        return False


_redis_client: Optional[redis.Redis | InMemoryRedisFallback] = None


def get_redis() -> redis.Redis | InMemoryRedisFallback:
    global _redis_client
    if _redis_client is not None:
        return _redis_client
    try:
        client = redis.Redis.from_url(settings.REDIS_URL, decode_responses=True, socket_connect_timeout=1)
        client.ping()
        _redis_client = client
        logger.info("redis_connected", url=settings.REDIS_URL)
    except Exception:
        logger.warning("redis_unavailable_using_memory_fallback")
        _redis_client = InMemoryRedisFallback()
    return _redis_client


def hold_key(event_id: int, seat_id: int) -> str:
    return f"seat_hold:{event_id}:{seat_id}"


def acquire_seat_hold(event_id: int, seat_id: int, user_id: int) -> tuple[bool, int]:
    r = get_redis()
    key = hold_key(event_id, seat_id)
    ttl = settings.SEAT_HOLD_TTL_SECONDS
    acquired = bool(r.set(key, str(user_id), ex=ttl, nx=True))
    if acquired:
        return True, ttl
    holder = r.get(key)
    if holder == str(user_id):
        r.set(key, str(user_id), ex=ttl)
        return True, ttl
    return False, max(0, int(r.ttl(key)))


def get_seat_holder(event_id: int, seat_id: int) -> Optional[int]:
    r = get_redis()
    val = r.get(hold_key(event_id, seat_id))
    return int(val) if val is not None else None


def release_seat_hold(event_id: int, seat_id: int) -> None:
    r = get_redis()
    r.delete(hold_key(event_id, seat_id))


def check_rate_limit(identifier: str) -> bool:
    r = get_redis()
    key = f"rate_limit:{identifier}"
    count = r.incr(key)
    if count == 1:
        r.expire(key, settings.RATE_LIMIT_WINDOW_SECONDS)
    return count <= settings.RATE_LIMIT_REQUESTS
