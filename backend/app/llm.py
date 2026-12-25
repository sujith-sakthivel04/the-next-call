"""Counts and limits every Gemini request, saves model names, and keeps answers for replay.
The prompts and settings stay in src/nextcall (temperature 0)."""
import hashlib
import json
from pathlib import Path

from nextcall import gemini, meko

from . import budget

CACHE = Path(__file__).resolve().parents[1] / ".cache" / "gemini"


class QuotaExhausted(Exception):
    pass


class GeminiError(Exception):
    pass


class _Counted:
    """Stands in for the Gemini client so each attempt (retries included) is counted."""

    def __init__(self, real):
        self.real = real
        self.models = self

    def generate_content(self, **kwargs):
        budget.check_gemini()
        try:
            response = self.real.models.generate_content(**kwargs)
        except Exception as e:
            meko.log_call("gemini_request", None, False, str(e))
            if "PerDay" in str(e):
                raise QuotaExhausted("Gemini's daily quota is used up") from None
            raise
        meko.log_call("gemini_request", None, True, kwargs.get("model", ""))
        return response


class Gemini:
    def __init__(self, reuse: bool = False):
        self.reuse = reuse

    def run(self, purpose: str, key_parts: list, call) -> dict:
        """call() uses nextcall's summarizer, comparer or generate. Answers are saved by input."""
        key = hashlib.sha256(json.dumps([gemini.MODEL, purpose, *key_parts], sort_keys=True).encode()).hexdigest()
        path = CACHE / f"{key}.json"
        if self.reuse and path.exists():
            return {**json.loads(path.read_text(encoding="utf-8")), "reused": True}
        if not isinstance(gemini._client, _Counted):
            gemini._client = _Counted(gemini.client())
        try:
            out = call()
        except (QuotaExhausted, budget.LimitReached):
            raise
        except Exception as e:
            raise GeminiError(f"Gemini request failed ({type(e).__name__})") from e
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
        return {**out, "reused": False}


def save_result(conn, purpose: str, subject_id: str, out: dict) -> None:
    conn.execute("INSERT INTO gemini_results (purpose, subject_id, model_requested, model_version, reused, text) "
                 "VALUES (%s, %s, %s, %s, %s, %s)",
                 (purpose, subject_id, out["model_requested"], out["model_version"], out["reused"], out["text"]))


def model_line(out: dict) -> str:
    source = "saved answer replayed" if out["reused"] else "live"
    line = f"Gemini ({source}): requested {out['model_requested']}, answered by {out['model_version']}"
    if out["model_version"] != out["model_requested"]:
        line += f"\n    WARNING: a different model answered ({out['model_version']})"
    return line
