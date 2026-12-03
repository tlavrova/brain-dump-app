"""Entry point: `brain-dump` runs the API server."""

import os

import uvicorn


def run() -> None:
    uvicorn.run(
        "brain_dump.api.app:create_app",
        factory=True,
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", "8000")),
        proxy_headers=True,
    )
