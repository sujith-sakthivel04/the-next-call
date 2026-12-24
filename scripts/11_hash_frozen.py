import hashlib, json, sys
from pathlib import Path
R = Path(__file__).resolve().parents[1]
files = ["src/nextcall/summarize.py", "src/nextcall/compare.py", "src/nextcall/order.py", "src/nextcall/gemini.py", "src/nextcall/casetext.py", "scripts/04_run_phase0_lib.py"]
for f in files: print(f"| `{f}` | `{hashlib.sha256((R / f).read_bytes()).hexdigest()[:16]}` |")
