"""Saves the recorded live run for the public demo, as data/demo/run.json.

    python backend/demo_run.py postgresql://...the database that holds the run

It only reads that database, in a read-only transaction. It leaves out the datapack ids, and refuses to write
anything if it finds something that looks like an email address or a key."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from app import db, demo   # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "data" / "demo" / "run.json"


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 1
    os.environ["DATABASE_URL"] = sys.argv[1]
    with db.connect() as conn:
        data = demo.export(conn)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Saved {OUT}\n" + "\n".join(f"  {table}: {len(rows)}" for table, rows in data.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
