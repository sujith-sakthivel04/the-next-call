"""One small Gemini provider. Same model, prompt and temperature 0 for every Phase 0 version."""
import json, os, time
from dotenv import load_dotenv
from google import genai
from google.genai import types
from .meko import ROOT, LEDGER

load_dotenv(ROOT / ".env")
MODEL = os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite"
TEMPERATURE = 0.0

SYSTEM = """You are a fraud-review assistant at a bank. When a bank agent asks a customer "Is this your new phone?" and the customer says yes, the bank normally accepts that answer.

Your job: given one open case, decide whether the bank should accept the answer and keep monitoring, or ask the customer another question before accepting it. Use only the evidence provided: the account events and the chat. If past cases are provided, they are earlier cases with their investigated outcome. Do not recommend blocking, paying or contacting anyone.

Reply with JSON only:
{"recommendation": "monitor" or "ask_another_question",
 "reason": one or two sentences,
 "cited_past_cases": [ids of any past cases your reasoning relies on, or []],
 "evidence_quote": an exact quote copied from the open case chat or from a cited past case, or ""}"""

_client = None
def client():
    global _client
    if _client is None: _client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    return _client


def ask(user_text: str) -> dict:
    t0 = time.time()
    for attempt in range(8):   # transient overload (503/429) only; same request is resent unchanged
        try:
            r = client().models.generate_content(
                model=MODEL, contents=user_text,
                config=types.GenerateContentConfig(system_instruction=SYSTEM, temperature=TEMPERATURE,
                                                   response_mime_type="application/json"))
            break
        except Exception as e:
            if attempt == 7 or not any(c in str(e) for c in ("503", "429", "500", "UNAVAILABLE")): raise
            time.sleep(min(60, 4 * 2 ** attempt))
    u = r.usage_metadata
    out = {"text": r.text or "", "prompt_tokens": u.prompt_token_count, "output_tokens": u.candidates_token_count,
           "thinking_tokens": getattr(u, "thoughts_token_count", None), "seconds": round(time.time() - t0, 2),
           "model_requested": MODEL, "model_version": r.model_version}
    with LEDGER.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"t": time.time(), "tool": "gemini_generate", "ok": bool(r.text), "note": MODEL, "model_version": r.model_version}) + "\n")
    return out


def user_prompt(open_case_text: str, past_texts: list[str] | None) -> str:
    s = "OPEN CASE\n" + open_case_text + "\n"
    if past_texts is not None:
        s += "\nPAST CASES\n" + ("\n\n".join(f"[{i+1}] {t}" for i, t in enumerate(past_texts)) if past_texts else "(none retrieved)") + "\n"
    return s


def generate(system: str, user_text: str, json_mode: bool = False) -> dict:
    """Plain-text generation with a caller-supplied system prompt (temperature 0, same model)."""
    for attempt in range(8):
        try:
            r = client().models.generate_content(
                model=MODEL, contents=user_text,
                config=types.GenerateContentConfig(system_instruction=system, temperature=TEMPERATURE, **({"response_mime_type": "application/json"} if json_mode else {})))
            break
        except Exception as e:
            if attempt == 7 or not any(c in str(e) for c in ("503", "429", "500", "UNAVAILABLE")): raise
            time.sleep(min(60, 4 * 2 ** attempt))
    u = r.usage_metadata
    with LEDGER.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"t": time.time(), "tool": "gemini_summarize", "ok": bool(r.text), "note": MODEL, "model_version": r.model_version}) + "\n")
    return {"text": (r.text or "").strip(), "prompt_tokens": u.prompt_token_count, "output_tokens": u.candidates_token_count,
            "model_requested": MODEL, "model_version": r.model_version}
