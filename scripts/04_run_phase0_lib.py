import json, math, re
from collections import Counter
TOK = lambda s: re.findall(r"[^\s.,?!।'\"():;|\-]+", s.lower())


class BM25:
    def __init__(self, docs: dict[str, str], k1=1.5, b=0.75):
        self.ids = list(docs); self.tf = [Counter(TOK(docs[i])) for i in self.ids]
        self.len = [sum(t.values()) for t in self.tf]; self.avg = sum(self.len) / len(self.len); self.k1, self.b = k1, b
        df = Counter(w for t in self.tf for w in t); n = len(self.ids)
        self.idf = {w: math.log(1 + (n - c + .5) / (c + .5)) for w, c in df.items()}
    def top(self, q: str, k=3):
        qs = set(TOK(q)); sc = []
        for i, t in enumerate(self.tf):
            s = sum(self.idf.get(w, 0) * t[w] * (self.k1 + 1) / (t[w] + self.k1 * (1 - self.b + self.b * self.len[i] / self.avg)) for w in qs if w in t)
            sc.append((s, self.ids[i]))
        return [i for s, i in sorted(sc, key=lambda x: (-x[0], x[1]))[:k] if s > 0]


def parse(r):
    t = "".join(c.text for c in r.content if getattr(c, "text", None))
    try: return json.loads(t)
    except Exception: return t

