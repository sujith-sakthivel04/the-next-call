"""4 throwaway chats for debugging the pipeline only. Never scored, never used to tune on the 33."""
import json
from pathlib import Path
R = Path(__file__).resolve().parents[1] / "data/phase0/debug"; R.mkdir(parents=True, exist_ok=True)
def mk(cid, lang, ev, chat):
    ev = [{"event_id": f"ev-9{i}{cid[-1]}", "minutes_before_chat": m, "type": t, "detail": d} for i, (m, t, d) in enumerate(ev)]
    chat = [{"speaker": s, "text": x, "delay_s": 10} for s, x in chat]
    (R / f"{cid}.json").write_text(json.dumps({"case_id": cid, "account": "acct-00000", "customer": "Test", "language_hint": lang, "events": ev, "chat": chat}, ensure_ascii=False, indent=2), encoding="utf-8")
Q = "Is this your new phone?"
mk("d1","en",[(40,"device_registered","new device registered on account"),(20,"payee_added","new payee added, first-transfer limit applies")],
   [("customer","Hi, is my new payee active yet?"),("agent",Q),("customer","Yes, it is. I upgraded my handset at the weekend sale."),("agent","Thank you, noted.")])
mk("d2","en",[(5,"login","login from known device")],
   [("customer","What is my savings interest rate?"),("agent","It is 3.5 percent."),("customer","Thanks.")])
mk("d3","hi",[(30,"device_registered","new device registered on account"),(15,"transfer_attempt","transfer attempted INR 70000 to saved payee")],
   [("customer","नमस्ते, एक ट्रांसफर अटका है।"),("agent","क्या यह आपका नया फ़ोन है?"),("customer","जी हाँ, यह मेरा नया फ़ोन है।"),("agent","धन्यवाद।")])
mk("d4","ta",[(60,"password_reset","app password reset completed"),(50,"device_registered","new device registered on account")],
   [("customer","வணக்கம், என் ஆப் ஓப்பன் ஆகல."),("agent","இது உங்கள் புதிய போனா?"),("customer","ஆமா, புதுசா வாங்கினது."),("agent","நன்றி.")])
print("debug chats written")
