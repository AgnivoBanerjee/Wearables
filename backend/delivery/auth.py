"""Bearer-token auth dependency — a single static demo token, matching the
architecture doc's lean-v1 auth choice (docs/01 §6: "single demo user/
device, simple token"). No login endpoint, no users table.
"""
from __future__ import annotations

import os

from fastapi import Header, HTTPException

_AUTH_TOKEN = os.environ.get("AUTH_TOKEN", "dev-demo-token")


def require_auth(authorization: str | None = Header(default=None)) -> None:
    if authorization != f"Bearer {_AUTH_TOKEN}":
        raise HTTPException(status_code=401, detail="invalid or missing bearer token")
