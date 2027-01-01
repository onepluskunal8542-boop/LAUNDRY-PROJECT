"""Per-instance sliding-window rate limiting middleware.

On a persistent single-process host this protects auth and write endpoints from casual abuse.
For multi-instance/serverless deployments, replace the in-memory store with a shared Postgres-backed limiter.
"""
import time
from collections import defaultdict, deque

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from .config import get_settings

_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, per_minute: int | None = None) -> None:
        super().__init__(app)
        self.per_minute = per_minute or get_settings().rate_limit_per_minute
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._last_prune = time.monotonic()

    async def dispatch(self, request: Request, call_next):
        if request.url.path in {"/health", "/docs", "/openapi.json", "/redoc"} or request.method not in _WRITE_METHODS:
            return await call_next(request)

        now = time.monotonic()
        if now - self._last_prune > 300:
            for key in list(self._hits.keys()):
                while self._hits[key] and now - self._hits[key][0] > 60:
                    self._hits[key].popleft()
                if not self._hits[key]:
                    del self._hits[key]
            self._last_prune = now

        client = request.client.host if request.client else "unknown"
        window = self._hits[client]
        while window and now - window[0] > 60:
            window.popleft()
        if len(window) >= self.per_minute:
            return JSONResponse(
                status_code=429,
                content={"error": {"code": "RATE_LIMITED", "message": "Too many requests. Please wait a moment and try again.", "details": {}}},
                headers={"Retry-After": "60"},
            )
        window.append(now)
        return await call_next(request)
