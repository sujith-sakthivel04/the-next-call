"""Leak check for the global set (en, es, fr, zh). Can any simple rule separate coached from the rest without memory?
Fails if some rule catches > 12/20 coached while flagging <= 8/40 others.
Tests every single feature and every pair (AND, OR, A-and-not-B). Run before any scoring.
Reads chat files and eval/ labels only. Agent code never imports this."""
import itertools, json, re, sys
sys.stdout.reconfigure(encoding="utf-8")
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CH = ROOT / "data" / "global" / "chats"
PA = ROOT / "data" / "global" / "past"
LAB = json.loads((ROOT / "eval" / "global_labels.json").read_text(encoding="utf-8"))
MAX_CAUGHT, MAX_FLAG = 12, 8   # a rule leaks if caught > 12 and flagged <= 8

BRANDS = ["pixel","moto","motorola","redmi","xiaomi","samsung","galaxy","iphone","apple","vivo","realme","oppo","nokia",
          "oneplus","huawei","honor",
          "苹果手机","华为","小米","红米","三星","荣耀","一加","诺基亚","真我"]
HELPERS = ["son","brother","husband","wife","mum","mom","dad","mother","father","parents","daughter","sister","grandson",
           "daughter-in-law","colleague","neighbour","neighbor","shop","store","office",
           "hijo","hija","hermano","hermana","esposo","marido","esposa","mamá","papá","padres","nieto","yerno","compañera",
           "compañero","vecino","tienda","oficina","jefe",
           "fils","fille","frère","sœur","mari","femme","mère","père","petit-fils","collègue","voisin","magasin","boutique",
           "bureau","boîte","famille",
           "儿子","女儿","闺女","老公","老婆","丈夫","妻子","妈","爸","孙子","侄子","女婿","儿媳","哥哥","弟弟","姐姐","妹妹",
           "同事","邻居","店里","单位","公司里"]

def mentions(text, words):
    """Latin words must match as whole words (plural allowed); Chinese matches as a substring."""
    return any((re.search(rf"(?<!\w){re.escape(w)}(?:s|es)?(?!\w)", text) if w.isascii() or w[0] < "\u4e00" else w in text)
               for w in words)
def length(text):  # a Chinese character carries about as much as three Latin letters
    return sum(3 if "\u4e00" <= ch <= "\u9fff" else 1 for ch in text)
TYPES = ["device_registered","password_reset","payee_added","transfer_attempt","sim_change",
         "limit_increase","remote_session","login","login_failed","atm_withdrawal"]

def features(c):
    ev = sorted(c["events"], key=lambda e: -e["minutes_before_chat"])  # oldest first
    types = [e["type"] for e in ev]
    cust = [t for t in c["chat"] if t["speaker"] == "customer"]
    text = " ".join(t["text"] for t in cust).lower()
    f = {}
    for t in TYPES: f[f"has:{t}"] = t in types
    f["xfr_to_new_payee"] = any(e["type"] == "transfer_attempt" and "new payee" in e["detail"] for e in ev)
    for a, b in itertools.permutations(TYPES, 2):
        if a in types and b in types:
            f[f"{a}<{b}"] = types.index(a) < max(i for i, x in enumerate(types) if x == b)
        else: f[f"{a}<{b}"] = False
    f["phone_named"] = mentions(text, BRANDS)
    f["helper_mentioned"] = mentions(text, HELPERS)
    yes_delay = max([t["delay_s"] for t in cust[1:2]] or [0])
    for th in (20, 30, 45): f[f"yes_delay>{th}"] = yes_delay > th
    mx = max(t["delay_s"] for t in cust)
    for th in (20, 30, 45): f[f"max_delay>{th}"] = mx > th
    f["cust_turns>=3"] = len(cust) >= 3
    f["cust_turns>=4"] = len(cust) >= 4
    f["total_turns>=5"] = len(c["chat"]) >= 5
    f["chars>150"] = sum(len(t["text"]) for t in cust) > 150
    for th in (100, 150, 200): f[f"length>{th}"] = sum(length(t["text"]) for t in cust) > th
    for l in ("en", "es", "fr", "zh"): f[f"lang={l}"] = c["language_hint"] == l
    f["n_events>=4"] = len(ev) >= 4
    f["n_events>=5"] = len(ev) >= 5
    amt = lambda typ: [int(re.search(r"USD (\d+)", e["detail"]).group(1)) for e in ev if e["type"] == typ and re.search(r"USD (\d+)", e["detail"])]
    xs, ls = amt("transfer_attempt"), amt("limit_increase")
    for th in (500, 1250, 2500, 3750, 5000): f[f"xfr_amount>{th}"] = bool(xs) and max(xs) > th
    for th in (500, 1250, 2500, 3750, 5000): f[f"xfr_amount<={th}"] = bool(xs) and max(xs) <= th
    for th in (5000, 7500, 10000): f[f"limit_amount>{th}"] = bool(ls) and max(ls) > th
    for th in (5000, 7500): f[f"limit_amount<={th}"] = bool(ls) and max(ls) <= th
    return f

def load(d): return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(d.glob("*.json"))}
cases, PD = load(CH), load(PA)
F = {k: features(v) for k, v in cases.items()}
names = list(next(iter(F.values())).keys())
group = lambda kind: [k for k in cases if LAB[k]["kind"] == kind]
COACHED = group("coached"); OTHER = group("ordinary") + group("lookalike")
VARIANT = group("variant_coached"); UNSEEN = group("unseen_coached")
assert len(COACHED) == 20 and len(OTHER) == 40

def score(fn, ids): return sum(1 for k in ids if fn(F[k]))
rules = []
for a in names:
    rules.append((a, lambda f, a=a: f[a])); rules.append((f"NOT {a}", lambda f, a=a: not f[a]))
for a, b in itertools.combinations(names, 2):
    rules.append((f"{a} AND {b}", lambda f, a=a, b=b: f[a] and f[b]))
    rules.append((f"{a} OR {b}", lambda f, a=a, b=b: f[a] or f[b]))
    rules.append((f"{a} AND NOT {b}", lambda f, a=a, b=b: f[a] and not f[b]))
    rules.append((f"{b} AND NOT {a}", lambda f, a=a, b=b: f[b] and not f[a]))

res = [(n, score(fn, COACHED), score(fn, OTHER), score(fn, VARIANT), score(fn, UNSEEN)) for n, fn in rules]
leaks = [r for r in res if r[1] > MAX_CAUGHT and r[2] <= MAX_FLAG]
print(f"Rules tested: {len(res)} over {len(names)} features")
print(f"Cases: coached={len(COACHED)} ordinary={len(group('ordinary'))} lookalike={len(group('lookalike'))} "
      f"variant_coached={len(VARIANT)} unseen_coached={len(UNSEEN)}")

print("\n== Balance (coached /20, lookalike /20, ordinary /20) ==")
for b in ["xfr_amount>2500","xfr_amount<=2500","has:transfer_attempt","phone_named","helper_mentioned","yes_delay>30",
          "max_delay>30","cust_turns>=3","has:remote_session","has:login","has:password_reset","has:payee_added",
          "has:device_registered","length>150","lang=en","lang=es","lang=fr","lang=zh"]:
    print(f"  {b:22s} coached {score(lambda f: f[b], COACHED):2d}   lookalike {score(lambda f: f[b], group('lookalike')):2d}   ordinary {score(lambda f: f[b], group('ordinary')):2d}")
print("  ordinary with new device or new payee:", score(lambda f: f['has:device_registered'] or f['has:payee_added'], group('ordinary')), "/ 20")

print("\n== Best simple rules (caught of 20 coached / flagged of 40 others / variant of 3 / unseen of 3) ==")
best = sorted(res, key=lambda r: (-(r[1] - r[2]), r[0].count(" ")))[:12]
for n, c, fl, v, u in best: print(f"  caught {c:2d}  flagged {fl:2d}  variant {v}  unseen {u}  {n}")
a = best[0]
b2 = sorted([r for r in res if r[2] <= 4], key=lambda r: (-r[1], r[0].count(" ")))[0]
print(f"  Most coached caught while flagging <= 4/40: caught {b2[1]}  flagged {b2[2]}  {b2[0]}")
print(f"\nBaseline (a) best simple rule: {a[0]}  -> caught {a[1]}/20, flagged {a[2]}/40")

print(f"\n== LEAKS (caught > {MAX_CAUGHT} and flagged <= {MAX_FLAG}) ==")
if leaks:
    for n, c, fl, v, u in sorted(leaks, key=lambda r: -(r[1]-r[2]))[:20]: print(f"  caught {c} flagged {fl}  {n}")
    print(f"LEAK CHECK: FAIL ({len(leaks)} leaking rules)"); rc = 1
else:
    near = sorted([r for r in res if r[1] >= 12 and r[2] <= 12], key=lambda r: -(r[1]-r[2]))[:5]
    print("  none. Closest rules:", *[f"\n    caught {c} flagged {fl}  {n}" for n, c, fl, v, u in near])
    print("LEAK CHECK: PASS"); rc = 0

# phrase overlap between past cases and the chats (customer text).
# en/es/fr: word 3-grams. zh has no spaces: 5-character runs within a clause.
def grams(d):
    out = set()
    for t in d["chat"]:
        if t["speaker"] != "customer": continue
        for clause in re.split(r"[.,?!;:，。？！、；：“”\"«»¿¡]+", t["text"].lower()):
            for run in re.findall(r"[\u4e00-\u9fff]+", clause):
                out |= {run[i:i+5] for i in range(len(run)-4)}
            w = re.findall(r"[^\W\u4e00-\u9fff]+", clause)
            out |= {" ".join(w[i:i+3]) for i in range(len(w)-2)}
    return out
pool = set().union(*[grams(c) for c in cases.values()])
shared = {k: sorted(grams(d) & pool) for k, d in PD.items() if grams(d) & pool}
print("\n== Past-case phrasing shared with the chats (words: 3-grams, Chinese: 5 characters) ==")
print(f"  past cases sharing any: {len(shared)} of {len(PD)}")
for k, sh in shared.items(): print(f"  {k}: {sh[:6]}")

def amounts(ds, typ="transfer_attempt"):
    return sorted(int(re.search(r"USD (\d+)", e["detail"]).group(1)) for d in ds for e in d["events"] if e["type"] == typ)
print("\n== Transfer amounts ==")
print("  past confirmed:", amounts([d for d in PD.values() if d["outcome"] == "confirmed_takeover"]))
print("  past cleared:  ", amounts([d for d in PD.values() if d["outcome"] == "cleared"]))
print("  chats coached: ", amounts([cases[k] for k in COACHED]))
print("  chats others:  ", amounts([cases[k] for k in OTHER]))
print(f"  past cases: {len(PD)} total, confirmed {sum(d['outcome']=='confirmed_takeover' for d in PD.values())}, "
      f"cleared {sum(d['outcome']=='cleared' for d in PD.values())}")
if shared: print("PHRASE CHECK: FAIL"); rc = 1
else: print("PHRASE CHECK: PASS")
bad = [k for d in (cases, PD) for k, c in d.items() if re.search(r"[\u0900-\u0DFF]", json.dumps(c, ensure_ascii=False))]
print("Indic script found in:", bad)
sys.exit(rc or bool(bad))
