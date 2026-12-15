"""Run the API: ``python -m whygraph`` (binds 127.0.0.1:8787 by default)."""

import uvicorn

from .settings import HOST, PORT


def main() -> None:
    uvicorn.run("whygraph.api:app", host=HOST, port=PORT, log_level="info")


if __name__ == "__main__":
    main()
