from time import monotonic

from fastapi.responses import JSONResponse
from starlette.requests import HTTPConnection

from backend.api.account_routes import COOKIE, ORIGINS, account
from backend.database.account_data import account_id
from backend.database.db import AccountDirectorySession

PUBLIC_ENDPOINTS = {
    ("GET", "/api/v1/auth/google"), ("GET", "/api/v1/auth/google/callback"),
    *(("POST", f"/api/v1/auth/{action}") for action in (
        "register", "login", "forgot-password", "reset-password", "verify-email",
        "resend-verification", "logout",
    )),
}

class AccountBoundary:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        kind = scope["type"]
        if kind not in {"websocket", "http"}:
            return await self.app(scope, receive, send)
        method = scope.get("method")
        path = scope["path"]
        connection = HTTPConnection(scope)
        origin = connection.headers.get("origin")
        if kind == "http":
            if method == "OPTIONS" or not path.startswith("/api/"):
                return await self.app(scope, receive, send)
            if method not in {"GET", "HEAD"} and origin not in ORIGINS:
                return await JSONResponse({"detail": "Request origin is not permitted."}, 403)(scope, receive, send)
            if (method, path) in PUBLIC_ENDPOINTS:
                return await self.app(scope, receive, send)
        elif origin not in ORIGINS:
            return await send({"type": "websocket.close", "code": 1008})

        with AccountDirectorySession() as db:
            user = account(db, connection.cookies.get(COOKIE))
        if user is None:
            if kind == "websocket":
                return await send({"type": "websocket.close", "code": 1008})
            return await JSONResponse({"detail": "Sign in to continue."}, 401)(scope, receive, send)

        context = account_id.set(user["id"])
        last_check = monotonic()

        async def authenticated_receive():
            nonlocal last_check
            message = await receive()
            if kind == "websocket" and message["type"] == "websocket.receive" and monotonic() - last_check >= 5:
                last_check = monotonic()
                with AccountDirectorySession() as db:
                    valid = account(db, connection.cookies.get(COOKIE)) is not None
                if not valid:
                    await send({"type": "websocket.close", "code": 1008})
                    return {"type": "websocket.disconnect", "code": 1008}
            return message

        try:
            return await self.app(scope, authenticated_receive, send)
        finally:
            account_id.reset(context)
