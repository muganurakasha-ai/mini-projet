"""Start the ParkWise eligibility engine using Python's standard library."""
import os

from parkwise_engine.main import serve


if __name__ == "__main__":
    host = os.getenv("ENGINE_HOST", "127.0.0.1")
    port = int(os.getenv("ENGINE_PORT", "5001"))
    serve(host=host, port=port)
