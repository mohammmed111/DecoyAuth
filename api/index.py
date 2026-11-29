"""Vercel Python Serverless Function entrypoint exposing DecoyAuth FastAPI + ONNX app."""

from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("DECOYAUTH_ENGINE", "onnx")

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "web" / "backend"
ML_DIR = ROOT_DIR / "ml"

for p in (str(BACKEND_DIR), str(ML_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from main import app  # noqa: E402, F401
