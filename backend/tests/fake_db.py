"""Minimal in-memory stand-in for the Mongo calls the app uses. NOT MongoDB: tests using it
verify application logic only. Use a real MongoDB for integration testing."""
import re, itertools
_ids = itertools.count(1)
class Col:
    def __init__(s): s.d = []
    def _m(s, doc, q):
        for k, v in (q or {}).items():
            x = doc.get(k)
            if isinstance(v, dict) and "$regex" in v:
                if not re.search(v["$regex"], str(x or ""), re.I if v.get("$options") == "i" else 0): return False
            elif isinstance(x, list):
                if v not in x: return False
            elif x != v: return False
        return True
    def _p(s, doc, proj):
        r = dict(doc)
        for k, v in (proj or {}).items():
            if v == 0: r.pop(k, None)
        return r
    def _add(s, doc): doc = dict(doc); doc.setdefault("_id", next(_ids)); s.d.append(doc)
    def count_documents(s, q): return len([x for x in s.d if s._m(x, q)])
    def insert_many(s, docs): [s._add(x) for x in docs]
    def insert_one(s, doc): s._add(doc)
    def find(s, q=None, proj=None): return [s._p(x, proj) for x in s.d if s._m(x, q)]
    def find_one(s, q, proj=None):
        r = s.find(q, proj); return r[0] if r else None
    def update_one(s, q, upd, upsert=False):
        for x in s.d:
            if s._m(x, q): x.update(upd["$set"]); return
        if upsert: s._add(upd["$set"])
    def delete_one(s, q):
        for i, x in enumerate(s.d):
            if s._m(x, q): del s.d[i]; return
    def create_index(s, *a, **k): pass
class FakeDB:
    def __init__(s): s.c = {}
    def __getattr__(s, n): return s.c.setdefault(n, Col())
