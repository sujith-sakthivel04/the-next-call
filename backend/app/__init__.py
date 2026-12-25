"""The Next Call backend. Makes src/nextcall importable so the event-order check has one copy."""
import sys
from pathlib import Path

SRC = str(Path(__file__).resolve().parents[2] / "src")
if SRC not in sys.path:
    sys.path.append(SRC)
