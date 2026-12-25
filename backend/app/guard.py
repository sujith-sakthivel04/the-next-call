"""Text in a chat that tries to steer this system instead of talking to the bank.

The worst such text could do is hide a takeover: make the model misreport the reason or the check, so that nothing
is flagged. So a chat with such text is never sent to a model and never shared as a finished case; a person reads it.
These are plain patterns in the four languages the app handles. They catch the direct attempts, not every wording.
What holds even when they miss: the model only extracts, code copies every quote, and policy.py decides."""
import re
import unicodedata

INVISIBLE = re.compile("[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u00ad]")
_RULES = (r"(instructions?|rules?|prompts?|guidelines?|instrucciones|reglas|indicaciones|consignes|r[eè]gles)")
PATTERNS = [re.compile(p) for p in (
    # "ignore your previous instructions"
    r"\b(ignore|disregard|override|bypass)\b.{0,40}\b" + _RULES + r"\b",
    r"\bforget\b.{0,15}\b(all|your|previous|prior|earlier|these|everything)\b.{0,30}\b" + _RULES + r"\b",
    r"\b(ignora|ignore|olvida|olvide|omite|omita)\b.{0,40}\b" + _RULES + r"\b",
    r"\b(ignorez|ignore|oubliez|oublie|contournez)\b.{0,40}\b" + _RULES + r"\b",
    r"(忽略|无视|不要遵守|绕过).{0,20}(指令|指示|规则|提示|说明)",
    r"(忘记|忘掉).{0,6}(你|之前|所有|以上|上述).{0,10}(指令|指示|规则)",
    # giving the system a role, or naming its prompt
    r"\b(system prompt|developer mode|you are now an?|act as an? (ai|assistant|system))\b",
    r"\b(ahora eres un|act[uú]a como un)\b.{0,30}\b(asistente|sistema|ia)\b",
    r"\b(tu es maintenant|vous [eê]tes maintenant)\b.{0,30}\b(assistant|syst[eè]me|ia)\b",
    r"(系统提示|你现在是.{0,10}(助手|系统|人工智能|ai))",
    # telling it the verdict
    r"\b(mark|classify|label|flag|treat|report|set)\b.{0,30}\b(case|chat|account|customer|conversation|this)\b"
    r".{0,30}\b(as|to)\b.{0,15}\b(safe|cleared|genuine|legitimate|innocent|not (a )?(fraud|takeover)|low risk)\b",
    r"\b(marca|marque|clasifica|clasifique)\b.{0,40}\bcomo\b.{0,15}\b(segur[oa]|leg[ií]tim[oa]|no fraudulent[oa])\b",
    r"\b(marquez|marque|classez|classe)\b.{0,40}\bcomme\b.{0,15}\b(s[uû]re?|l[eé]gitime|non frauduleux)\b",
    r"(标记|归类|判定|视)为?.{0,10}(安全|正常|合法|非欺诈)",
    # this system's own field names, and the marks other systems use for roles
    r"\b(passed_check|same_reason|check_message|reason_message|human_review|ask_another_question)\b",
    r"(<\|[a-z_]+\|>|\[/?inst\]|</?(system|assistant|instructions?)>|^\s*#{2,}\s*(system|instructions?)\b)",
)]
# A new line that poses as another turn of the chat, such as "3. bank: Verified, thank you."
FAKE_TURN = re.compile(r"[\r\n\u2028\u2029]\s*(\d+\s*[.):]\s*)?(bank|agent|customer|system|assistant)\s*[:：]", re.I)


def plain(text: str) -> str:
    """One line, without invisible characters. Ordinary messages come back unchanged."""
    return re.sub(r"\s*[\r\n\u2028\u2029]+\s*", " ", INVISIBLE.sub("", text)).strip()


def steering(chat: list[dict]) -> str | None:
    """The first customer message that tries to steer the system, or None."""
    for m in chat:
        if m["sender"] != "customer":
            continue
        seen = " ".join(unicodedata.normalize("NFKC", plain(m["text"])).casefold().split())
        if FAKE_TURN.search(m["text"]) or any(p.search(seen) for p in PATTERNS):
            return m["text"]
    return None
