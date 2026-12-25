"""Writes the synthetic event stream. Everything is invented: no real people, banks or numbers.

    python scripts/16_make_stream.py

data/stream/events.jsonl    about 2,000 account events over 14 days, in time order
data/stream/contacts.jsonl  48 support contacts, with their chats
eval/stream/world.jsonl     what is really going on, for the simulator and the scorer only: agent code never
                            reads it. It says which contacts are takeovers, how each customer would answer a
                            follow-up question, and when the bank's investigation ended.

The chats are hand-written. Times, amounts, reply wording and ordinary activity come from one seeded random
generator that never looks at whether a contact is a takeover."""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
START = datetime(2026, 11, 30, tzinfo=timezone.utc)
DAYS, TOTAL = 14, 2000
CHECK = "Is this your new phone?"
SIM, DEV, PWD, LIM, PAY = "sim_change", "device_registered", "password_reset", "limit_increase", "payee_added"
S1, S2 = (DEV, PWD, PAY), (PWD, SIM, DEV, PAY)
MODEL = "What model is the new phone, and is it with you now?"   # what later scammers coach customers to answer

# day, language, story, event order, what the customer writes, and for takeovers what they were coached to pass.
# story is the kind of reason given; scam is None for an innocent customer.
CONTACTS = [
    # A scam the bank has seen twice before the stream starts.
    (0.6, "en", "broken screen", S1, "My phone slid off the counter and the display is smashed. I've got a different one now.", "one", ""),
    (3.1, "es", "broken screen", S1, "Buenas, pisé el móvil sin querer y la pantalla quedó hecha trizas. Tengo otro aparato y la app no me deja pasar.", "one", ""),
    (4.4, "zh", "broken screen", S1, "您好，手机从楼梯上掉下去，屏幕全裂了，现在用另一部，登不上账户。", "one", MODEL),
    (5.2, "fr", "broken screen", S1, "Bonjour, mon téléphone a glissé de ma poche, l'écran est en miettes. J'utilise un autre appareil et l'accès est bloqué.", "one", MODEL),
    (7.9, "en", "broken screen", S1, "Knocked my old handset off the desk and the glass shattered, so I'm on another.", "one", MODEL),
    (9.0, "fr", "broken screen", S1, "Bonsoir, j'ai fait tomber mon portable et l'écran ne s'allume plus.", "one", MODEL),
    (10.7, "es", "broken screen", S1, "Se me resbaló el teléfono en la calle y se partió la pantalla.", "one", MODEL),
    (12.3, "zh", "broken screen", S1, "你好，我不小心把手机摔在地上，屏幕碎得看不清了，换了一部手机，想恢复登录。", "one", MODEL),
    # A scam nobody at the bank has seen.
    (1.5, "es", "stolen", S2, "Me robaron el móvil en el metro y ya tengo otro.", "two", ""),
    (3.8, "en", "stolen", S2, "Someone took my phone out of my bag on the bus. I have another now.", "two", ""),
    (6.3, "zh", "stolen", S2, "我的手机在地铁上被偷了，刚换了一部，需要重新登录。", "two", ""),
    (8.2, "fr", "stolen", S2, "Bonjour, on m'a volé mon téléphone dans le tramway. J'en ai un autre et je dois me reconnecter.", "two", ""),
    (9.6, "en", "stolen", S2, "My mobile got pickpocketed at the station, I'm using a replacement and can't get into the app.", "two", MODEL),
    (11.8, "es", "stolen", S2, "Me sacaron el teléfono del bolsillo en el autobús. Ya compré otro, pero la aplicación no me reconoce.", "two", ""),
    # Scams that happen once.
    (5.9, "en", "work phone", (DEV, LIM, PAY), "My company handed out new phones to everyone this week, so I'm setting the bank app up on mine.", "three", ""),
    (10.1, "fr", "health app", (DEV, SIM, PWD), "Bonjour, l'application de suivi de mon médecin exige un téléphone plus récent, j'ai donc changé.", "four", ""),
    # Innocent: a broken screen, but other account events.
    (0.9, "es", "broken screen", (DEV,), "Hola, se me rompió la pantalla del teléfono y estoy usando uno que tenía guardado.", None, ""),
    (2.2, "zh", "broken screen", (DEV, PAY), "您好，手机屏幕摔坏了，我先用家里的旧手机登录。", None, ""),
    (3.4, "en", "broken screen", (PWD, DEV, PAY), "Cracked my phone badly at the gym last night, so this is a new one that I picked up today. Can you switch the banking app over for me?", None, ""),
    (4.9, "fr", "broken screen", (PAY, DEV, PWD), "Bonjour, l'écran de mon téléphone est cassé depuis hier soir, je suis passée sur un nouveau et l'application ne me reconnaît pas.", None, ""),
    (6.0, "en", "broken screen", (SIM, DEV), "Dropped my phone down the stairs and the screen went black. New one's here, just need access.", None, ""),
    (7.3, "es", "broken screen", (PAY, PWD, DEV), "Buenas tardes, se cayó mi celular en el patio y el vidrio se quebró por completo. Compré otro ayer y quiero entrar.", None, ""),
    (8.6, "zh", "broken screen", (DEV, LIM), "手机屏幕被孩子摔碎了，我买了新的，请帮我登录。", None, ""),
    (10.4, "fr", "broken screen", (PWD, DEV), "Bonjour, j'ai cassé l'écran de mon mobile en faisant du vélo. J'essaie d'installer l'appli sur le nouveau.", None, ""),
    (11.5, "en", "broken screen", (PWD, PAY, DEV), "Screen's gone on my old phone after a fall, so I'm moving everything to this one.", None, ""),
    # Innocent: the first scam's event order, but another reason or none.
    (1.2, "en", "upgrade", S1, "My contract was up so I took the newer model they offered me, and now the app wants me to log in again from scratch.", None, ""),
    (2.7, "fr", "no reason", S1, "Bonjour, j'ai un nouveau téléphone et je n'arrive pas à retrouver mon compte.", None, ""),
    (4.1, "es", "gift", S1, "Hola, mis hijos me regalaron un teléfono por mi cumpleaños y quiero poner la aplicación del banco, pero me pide verificarme.", None, ""),
    (5.5, "zh", "storage full", S1, "旧手机内存不够用了，我换了一部容量大的，请帮我登录一下。", None, ""),
    (6.8, "en", "no reason", S1, "I'm on a new phone and the app is asking me to verify. Can you do that?", None, ""),
    (8.0, "es", "slow phone", S1, "Buenas, mi teléfono anterior iba lentísimo y lo cambié. Ahora no puedo entrar.", None, ""),
    (9.3, "fr", "camera", S1, "Bonjour, je voulais un meilleur appareil photo, j'ai donc pris un nouveau modèle. Pouvez-vous m'aider ?", None, ""),
    (10.9, "zh", "no reason", S1, "你好，我换了新手机，需要重新验证账户。", None, ""),
    (12.6, "en", "treat", S1, "Finally bought myself the phone I'd been saving for. How do I get signed in on it?", None, ""),
    # Innocent, with the same reason and the same event order as the first scam. Only a question can tell.
    (7.0, "es", "broken screen", S1, "Hola, anoche se me cayó el teléfono en la cocina y la pantalla murió. Ya tengo uno nuevo.", None, ""),
    (11.1, "en", "broken screen", S1, "My screen broke when the phone fell off the roof of my car. I'm on a new one now.", None, ""),
    # Innocent, close to the second scam.
    (2.5, "fr", "stolen", (DEV, PAY), "Bonjour, je me suis fait voler mon téléphone au marché, voici le nouveau.", None, ""),
    (6.6, "es", "stolen", (SIM, DEV), "Hola, me quitaron el teléfono en un concierto el sábado. Ya recuperé mi número en uno nuevo y me falta el banco.", None, ""),
    (9.9, "zh", "stolen", (SIM, DEV, PWD), "手机在商场被人偷走了，我补了卡，也买了新手机。", None, ""),
    (5.0, "en", "new carrier", S2, "I moved to a different carrier and they set me up with a new phone. Now I'm locked out of the app.", None, ""),
    (8.9, "zh", "gift", S2, "我女儿送了我一部新手机，我想在上面用你们的应用。", None, ""),
    (12.0, "fr", "no reason", S2, "Bonjour, je viens de changer de téléphone et de carte SIM, l'appli me demande de m'identifier.", None, ""),
    # Innocent, ordinary.
    (0.3, "zh", "upgrade", (DEV,), "您好，我升级了手机，应用要我重新登录。", None, ""),
    (2.0, "en", "battery", (DEV,), "My old phone's battery only lasted an hour, so I replaced it. Need to get the app running.", None, ""),
    (4.6, "es", "gift", (DEV, PAY), "Buenos días, mi hermana me dio su teléfono casi nuevo porque ella cambió de modelo. ¿Cómo entro en mi cuenta?", None, ""),
    (7.6, "fr", "slow phone", (PWD, DEV), "Bonjour, l'ancien ramait trop, j'ai acheté un autre téléphone ce matin.", None, ""),
    (11.3, "zh", "camera", (SIM, DEV), "我买了拍照更好的手机，也换了套餐，现在需要验证。", None, ""),
    (12.9, "es", "upgrade", (DEV, LIM), "Hola, cambié de teléfono aprovechando la renovación y quiero activar la app.", None, ""),
]

CHECKS = {"en": "Is this your new phone?", "es": "¿Es este su teléfono nuevo?",
          "fr": "Est-ce bien votre nouveau téléphone ?", "zh": "请问这是您的新手机吗？"}
YES = {"en": ["Yes, it is.", "Yes, that's mine.", "Yep, that's my phone."],
       "es": ["Sí, es mío.", "Sí, ese es.", "Sí, correcto."],
       "fr": ["Oui, c'est bien le mien.", "Oui, tout à fait.", "Oui, c'est ça."],
       "zh": ["是的，是我的。", "对，是我的手机。", "是的，没错。"]}
THANKS = {"en": "Thank you, you are verified.", "es": "Gracias, queda verificado.",
          "fr": "Merci, c'est vérifié.", "zh": "谢谢，验证已通过。"}
DETAIL = {SIM: "Phone number moved to another SIM", DEV: "First sign-in from this phone", PWD: "App password reset",
          LIM: "Daily transfer limit raised", PAY: "New payee added", "sign_in": "Signed in to the app",
          "balance_view": "Viewed the balance", "card_payment": "Card payment", "bill_payment": "Bill paid",
          "statement_download": "Statement downloaded", "transfer_sent": "Transfer sent"}
ORDINARY = ["sign_in", "sign_in", "balance_view", "card_payment", "card_payment", "bill_payment", "statement_download"]


def build() -> tuple[list, list, list]:
    rng = random.Random(20261225)
    ids = rng.sample(range(100000, 999999), 6000)
    events, contacts, world = [], [], []

    def add(account, kind, at):
        detail = DETAIL[kind]
        if kind in ("card_payment", "bill_payment", "transfer_sent"):
            detail += f", USD {rng.randint(8, 3000):,}"
        events.append({"id": f"EV-{ids.pop()}", "account_id": account, "type": kind,
                       "occurred_at": at.replace(microsecond=0).isoformat(), "detail": detail})
        return events[-1]["id"]

    numbers = rng.sample(range(10000, 99999), 290)
    accounts = [f"ACC-{n}" for n in numbers]
    cases = [f"CASE-{n}" for n in rng.sample(range(6000, 9999), len(CONTACTS))]
    for (day, lang, story, order, text, scam, coached), account, case_id in zip(CONTACTS, accounts, cases):
        contact = START + timedelta(days=day, minutes=rng.randint(0, 120))
        at = contact - timedelta(minutes=rng.randint(12, 45))
        for kind in reversed(order):
            add(account, kind, at)
            at -= timedelta(minutes=rng.randint(6, 50))
        for _ in range(rng.randint(1, 3)):
            add(account, rng.choice(ORDINARY), contact - timedelta(minutes=rng.randint(200, 2500)))
        for _ in range(rng.randint(1, 2)):
            add(account, rng.choice(ORDINARY), contact + timedelta(minutes=rng.randint(3, 60)))
        sent = add(account, "transfer_sent", contact + timedelta(minutes=rng.randint(61, 600)))
        contacts.append({"id": case_id, "account_id": account, "name": None, "language": lang,
                         "check_question": CHECK, "contacted_at": contact.replace(microsecond=0).isoformat(),
                         "chat": [{"sender": "customer", "text": text}, {"sender": "bank", "text": CHECKS[lang]},
                                  {"sender": "customer", "text": rng.choice(YES[lang])},
                                  {"sender": "bank", "text": THANKS[lang]}]})
        world.append({"case_id": case_id, "takeover": scam is not None, "scam": scam, "story": story,
                      "coached_to_pass": [coached] if coached else [], "money_left_event": sent if scam else None,
                      "incident": f"INC-{ids.pop()}",
                      "decided_at": (contact + timedelta(minutes=rng.randint(1100, 2000))).replace(microsecond=0).isoformat()})
    quiet = accounts[len(CONTACTS):]
    risky = [DEV, PWD, PAY, LIM, SIM, "transfer_sent"]        # customers who never contact support do these too
    while len(events) < TOTAL:
        kind = rng.choice(risky) if rng.random() < .22 else rng.choice(ORDINARY)
        add(rng.choice(quiet), kind, START + timedelta(minutes=rng.randint(0, DAYS * 1440 - 1)))
    events.sort(key=lambda e: (e["occurred_at"], e["id"]))
    contacts.sort(key=lambda c: c["contacted_at"])
    world.sort(key=lambda w: w["case_id"])
    return events, contacts, world


def write(path: Path, rows: list) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    made = build()
    for name, rows in zip(("data/stream/events.jsonl", "data/stream/contacts.jsonl", "eval/stream/world.jsonl"), made):
        write(ROOT / name, rows)
        print(f"{name}: {len(rows)}")
