"""Accounts, Scheme Passport, gap analysis, partner registration/matching, consent sharing,
scheme change tracking, application tracking, notifications. All data is prototype data."""
import re, uuid, json, datetime as dt
from functools import wraps
from flask import request, jsonify, g
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from engine import evaluate

NP = {"_id": 0}
STAGES = [("shortlisted", "Scheme shortlisted"), ("eligibility_checked", "Eligibility checked"), ("preparing_documents", "Documents being prepared"),
          ("ready_to_apply", "Ready to apply"), ("submitted", "Application submitted"), ("under_review", "Under review"),
          ("info_requested", "Additional information requested"), ("approved", "Approved (as reported)"), ("rejected", "Rejected (as reported)"), ("withdrawn", "Withdrawn")]
STAGE_IDS = [s for s, _ in STAGES]
VISIBLE = ("approved", "sample")
PTYPES = ["bank", "nbfc", "mfi", "cooperative", "other"]
ENUMS = {"gender": ["Female", "Male", "Other"], "social_category": ["General", "SC", "ST", "OBC", "Minority"], "category": ["entrepreneur", "student"],
         "business_stage": ["new", "existing"], "business_category": ["micro", "small", "medium"], "sector": ["manufacturing", "service", "trading", "agri-allied", "other"],
         "education": ["Below 10th", "10th", "12th", "Diploma", "Graduate", "Postgraduate", "Other"]}
NUMS = {"age": (14, 100, True), "annual_family_income": (0, 1e9, False), "loan_amount": (0, 1e10, False)}
STRS = {"name": 80, "phone": 20, "state": 60, "district": 60, "occupation": 80, "business_name": 120, "assistance_needed": 400}
LABELS = {"name": "Full name", "age": "Age", "phone": "Phone", "contact_email": "Account email", "state": "State", "district": "District", "education": "Education", "occupation": "Occupation",
          "annual_family_income": "Annual family income", "category": "Applicant category", "gender": "Gender", "social_category": "Social category", "business_stage": "Business stage",
          "business_name": "Business name", "sector": "Sector", "business_category": "Business category", "loan_amount": "Financial assistance needed (Rs)", "admitted": "Admission secured",
          "assistance_needed": "Assistance requirements", "social_category_or_gender": "Gender or social category"}
SHARE_FIELDS = list(LABELS.keys() - {"social_category_or_gender"})
RULE_FIELDS = {"age", "category", "business_stage", "loan_amount", "social_category_or_gender", "annual_family_income", "admitted"}
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
URL = re.compile(r"^https?://[^\s]+$")
now = lambda: dt.datetime.utcnow().isoformat(timespec="seconds") + "Z"
nid = lambda: uuid.uuid4().hex

def pub_partner(p):
    keys = ["pid", "name", "type", "state", "district", "address", "operating_locations", "schemes", "services", "contact_email", "contact_phone", "website", "status"]
    o = {k: p.get(k) for k in keys}
    o["sample"] = bool(p.get("sample")); o["verified"] = bool(p.get("verified"))
    o["verification_label"] = ("DEMO / SAMPLE record, not a real institution" if o["sample"] else
        "Approved by SchemeMate admin (prototype review, not an official government authorization)" if p.get("status") == "approved" else "Pending admin review")
    o["can_receive_requests"] = p.get("status") == "approved" and bool(p.get("owner_user_id"))
    return o

def validate_profile(d):
    c, e = {}, {}
    for k, mx in STRS.items():
        v = d.get(k)
        if v in (None, ""): continue
        v = str(v).strip()
        if len(v) > mx: e[k] = f"Maximum {mx} characters"
        elif k == "phone" and not re.fullmatch(r"\+?\d{10,13}", v.replace(" ", "")): e[k] = "Enter a valid phone number (10 to 13 digits)"
        else: c[k] = v
    for k, opts in ENUMS.items():
        v = d.get(k)
        if v in (None, ""): continue
        if v in opts: c[k] = v
        else: e[k] = "Choose a valid option"
    for k, (lo, hi, integer) in NUMS.items():
        v = d.get(k)
        if v in (None, ""): continue
        try: n = float(v)
        except (TypeError, ValueError): e[k] = "Enter a number"; continue
        if not (lo <= n <= hi): e[k] = f"Must be between {lo:g} and {hi:g}"; continue
        c[k] = int(n) if integer or n == int(n) else n
    if d.get("admitted") not in (None, ""):
        if isinstance(d["admitted"], bool): c["admitted"] = d["admitted"]
        else: e["admitted"] = "Must be yes or no"
    return c, e

def missing(p):
    req = ["name", "age", "state", "district", "category"] + (["business_stage", "loan_amount"] if p.get("category") == "entrepreneur" else ["admitted", "annual_family_income"] if p.get("category") == "student" else [])
    return [k for k in req if p.get(k) in (None, "")]

def check_rules(rules):
    if not isinstance(rules, list) or not 1 <= len(rules) <= 15: return "rules must be a list of 1 to 15 items"
    for r in rules:
        if not isinstance(r, dict) or r.get("field") not in RULE_FIELDS or r.get("op") not in ("eq", "gte", "lte", "between", "in") or not str(r.get("label", "")).strip(): return "each rule needs a valid field, op and label"
        v, o = r.get("value"), r["op"]
        num = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool)
        if (o in ("gte", "lte") and not num(v)) or (o == "between" and not (isinstance(v, list) and len(v) == 2 and all(map(num, v)))) or (o == "in" and not isinstance(v, list)) or (o == "eq" and isinstance(v, (list, dict))):
            return "rule value does not match its operator"
    return None

def diff_scheme(old, new):
    ch = []
    add = lambda kind, f, b, a: ch.append({"kind": kind, "field": f, "before": b, "after": a})
    if old.get("name") != new.get("name"): add("other", "Scheme name", old.get("name"), new.get("name"))
    if old.get("summary") != new.get("summary"): add("benefits", "Summary / assistance or loan limits", old.get("summary"), new.get("summary"))
    if old.get("source") != new.get("source"): add("other", "Official source link", old.get("source"), new.get("source"))
    if (old.get("application_period") or "") != (new.get("application_period") or ""): add("application_period", "Application period", old.get("application_period") or "Not recorded", new.get("application_period") or "Not recorded")
    fmt = lambda rs: "\n".join(f"{r['label']}  [{r['field']} {r['op']} {r['value']}]" for r in rs)
    if fmt(old["rules"]) != fmt(new["rules"]): add("eligibility", "Eligibility conditions", fmt(old["rules"]), fmt(new["rules"]))
    if old["documents"] != new["documents"]: add("documents", "Required documents", "\n".join(old["documents"]), "\n".join(new["documents"]))
    return ch

def bootstrap(db, admin_email=None, admin_password=None):
    """Idempotent migration: gives legacy partner docs ids/status, creates the admin account from env."""
    for p in db.partners.find({}):
        up = {}
        if not p.get("pid"): up["pid"] = nid()
        if not p.get("status"): up["status"] = "sample" if p.get("sample") else "approved"
        if "verified" not in p: up["verified"] = bool(not p.get("sample") and up.get("status", p.get("status")) == "approved")
        if up: db.partners.update_one({"_id": p["_id"]}, {"$set": up})
    if admin_email and admin_password and not db.users.find_one({"email": admin_email.lower()}, NP):
        db.users.insert_one({"id": nid(), "email": admin_email.lower(), "password_hash": generate_password_hash(admin_password), "role": "admin", "name": "Administrator", "created_at": now()})

def register(app, get_db):
    D = get_db
    err = lambda m, c=400, **x: (jsonify(error=m, **x), c)
    def body():
        d = request.get_json(silent=True); return d if isinstance(d, dict) else {}
    ser = lambda: URLSafeTimedSerializer(app.config.get("SECRET", "dev-only-change-me"))
    def optional_user():
        h = request.headers.get("Authorization", "")
        if not h.startswith("Bearer "): return None
        try: uid = ser().loads(h[7:], max_age=7 * 86400)["uid"]
        except (BadSignature, SignatureExpired, KeyError): return None
        return D().users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    def need(*roles):
        def deco(f):
            @wraps(f)
            def w(*a, **k):
                u = optional_user()
                if not u: return err("Please log in to continue (your session may have expired).", 401)
                if roles and u["role"] not in roles: return err("Your account type does not have access to this feature.", 403)
                g.user = u; return f(*a, **k)
            return w
        return deco
    sch = lambda sid: D().schemes.find_one({"id": sid}, NP)
    prof = lambda uid: D().profiles.find_one({"user_id": uid}, NP) or {}
    def notify(uid, text, link=None): D().notifications.insert_one({"id": nid(), "user_id": uid, "text": text, "link": link, "read": False, "created_at": now()})
    def ensure_app(uid, sid):
        a = D().applications.find_one({"user_id": uid, "scheme_id": sid}, NP)
        if a: return a
        a = {"id": nid(), "user_id": uid, "scheme_id": sid, "stage": "shortlisted", "notes": "", "submitted_date": None, "status_source": "user-reported", "verified_by_official_integration": False,
             "history": [{"stage": "shortlisted", "at": now(), "source": "user-reported", "note": None}], "created_at": now(), "updated_at": now()}
        D().applications.insert_one(dict(a)); return a
    def set_stage(a, stage, source, note=None):
        h = list(a["history"]) + [{"stage": stage, "at": now(), "source": source, "note": note}]
        D().applications.update_one({"id": a["id"]}, {"$set": {"stage": stage, "history": h, "status_source": source, "updated_at": now()}})
    def add_note(a, text):
        h = list(a["history"]) + [{"stage": a["stage"], "at": now(), "source": "partner-reported", "note": text, "kind": "communication"}]
        D().applications.update_one({"id": a["id"]}, {"$set": {"history": h, "updated_at": now()}})
    visible_partners = lambda: [p for p in D().partners.find({}, NP) if p.get("status") in VISIBLE]
    pub_user = lambda u: {"id": u["id"], "email": u["email"], "role": u["role"], "name": u["name"]}

    # ---------- auth ----------
    @app.post("/api/auth/register")
    def auth_register():
        d = body(); email = str(d.get("email", "")).strip().lower(); pw = str(d.get("password", "")); name = str(d.get("name", "")).strip(); role = d.get("role", "applicant")
        if role not in ("applicant", "partner"): return err("Account type must be applicant or partner.")
        if not EMAIL.match(email): return err("Enter a valid email address.")
        if len(pw) < 8: return err("Password must be at least 8 characters.")
        if not 2 <= len(name) <= 80: return err("Name must be 2 to 80 characters.")
        if D().users.find_one({"email": email}, NP): return err("An account with this email already exists.", 409)
        u = {"id": nid(), "email": email, "password_hash": generate_password_hash(pw), "role": role, "name": name, "created_at": now()}
        D().users.insert_one(dict(u))
        return {"token": ser().dumps({"uid": u["id"]}), "user": pub_user(u)}, 201
    @app.post("/api/auth/login")
    def auth_login():
        d = body(); u = D().users.find_one({"email": str(d.get("email", "")).strip().lower()}, NP)
        if not u or not check_password_hash(u["password_hash"], str(d.get("password", ""))): return err("Incorrect email or password.", 401)
        return {"token": ser().dumps({"uid": u["id"]}), "user": pub_user(u)}
    @app.get("/api/auth/me")
    @need()
    def auth_me(): return {"user": pub_user(g.user)}

    # ---------- passport ----------
    @app.get("/api/me/profile")
    @need("applicant")
    def get_profile():
        p = prof(g.user["id"]); p.pop("user_id", None); m = missing(p)
        return {"profile": p, "complete": not m, "missing": m, "labels": LABELS, "email": g.user["email"]}
    @app.put("/api/me/profile")
    @need("applicant")
    def put_profile():
        c, e = validate_profile(body())
        if e: return err("Please correct the highlighted fields.", 400, fields=e)
        if c.get("category") == "entrepreneur": [c.pop(k, None) for k in ("admitted",)]
        D().profiles.delete_one({"user_id": g.user["id"]}); D().profiles.insert_one({**c, "user_id": g.user["id"], "updated_at": now()})
        return {"profile": c, "complete": not missing(c), "missing": missing(c)}
    @app.post("/api/me/eligibility")
    @need("applicant")
    def my_eligibility():
        uid = g.user["id"]; p = prof(uid); m = missing(p)
        if m: return err("Complete your Scheme Passport first. Missing: " + ", ".join(LABELS[k] for k in m), 400, missing=m)
        every = request.args.get("all") == "1"
        res = [evaluate(s, p) for s in D().schemes.find({}, NP) if every or s["category"] == p["category"]]
        res.sort(key=lambda x: {"eligible": 0, "possibly_eligible": 1, "not_eligible": 2}[x["status"]])
        for sv in D().saved.find({"user_id": uid}, NP):
            a = ensure_app(uid, sv["scheme_id"])
            if a["stage"] == "shortlisted": set_stage(a, "eligibility_checked", "system", "Eligibility check run")
        return {"results": res, "counts": {k: sum(r["status"] == k for r in res) for k in ("eligible", "possibly_eligible", "not_eligible")},
                "note": "Indicative, rule-based result. The government authority or lender makes the final decision."}

    # ---------- gap analyzer ----------
    @app.get("/api/me/gap/<sid>")
    @need("applicant")
    def gap(sid):
        s = sch(sid)
        if not s: return err("Unknown scheme.", 404)
        uid = g.user["id"]; ev = evaluate(s, prof(uid)); sv = D().saved.find_one({"user_id": uid, "scheme_id": sid}, NP)
        have = set((sv or {}).get("docs_available", []))
        docs = [{"name": x, "available": x in have} for x in s["documents"]]
        ok = [r for r in ev["rules"] if r["result"] == "pass"]; bad = [r for r in ev["rules"] if r["result"] == "fail"]; unk = [r for r in ev["rules"] if r["result"] == "unknown"]
        total = len(ev["rules"]) + len(docs); done = len(ok) + sum(d["available"] for d in docs)
        verify = [d["name"] for d in docs if "if applicable" in d["name"].lower()] + [f"Confirm condition: {r['rule']}" for r in unk]
        verify.append("Scheme details last verified: " + (s.get("last_verified") or "never (unverified). Confirm on the official source"))
        steps = []
        if bad: steps.append("You do not meet some current rules. Re-check your Scheme Passport for mistakes and confirm the rules on the official source before applying.")
        if unk: steps.append("Add the missing information to your Scheme Passport, then run Check My Eligibility again.")
        if any(not d["available"] for d in docs): steps.append("Gather and mark the missing documents: " + ", ".join(d["name"] for d in docs if not d["available"]) + ".")
        if not bad and not unk and all(d["available"] for d in docs): steps.append("Your checklist is complete. Find a suitable partner or apply through the official source.")
        steps.append("Confirm current terms and the application process at " + s["source"])
        return {"scheme": {"id": sid, "name": s["name"], "source": s["source"], "last_verified": s.get("last_verified")}, "satisfied": ok, "failed": bad, "unknown": unk,
                "missing_info": [{"field": r["field"], "label": LABELS.get(r["field"], r["field"]), "needed_for": r["rule"]} for r in unk],
                "documents": docs, "to_verify": verify, "next_steps": steps, "saved": bool(sv), "blocked": bool(bad),
                "readiness": {"percent": round(100 * done / total) if total else 0, "done": done, "total": total, "basis": "Checklist completion only (rules met + documents ready). This is NOT a loan approval probability."}}

    # ---------- saved + applications ----------
    @app.get("/api/me/saved")
    @need("applicant")
    def saved_list():
        uid = g.user["id"]; out = []
        for sv in D().saved.find({"user_id": uid}, NP):
            s = sch(sv["scheme_id"]); a = D().applications.find_one({"user_id": uid, "scheme_id": sv["scheme_id"]}, NP)
            if s: out.append({"scheme_id": s["id"], "name": s["name"], "summary": s["summary"], "source": s["source"], "last_verified": s.get("last_verified"), "docs_available": sv.get("docs_available", []), "stage": a["stage"] if a else None, "saved_at": sv["created_at"]})
        return jsonify(out)
    @app.put("/api/me/saved/<sid>")
    @need("applicant")
    def save_scheme(sid):
        if not sch(sid): return err("Unknown scheme.", 404)
        uid = g.user["id"]
        if not D().saved.find_one({"user_id": uid, "scheme_id": sid}, NP): D().saved.insert_one({"user_id": uid, "scheme_id": sid, "docs_available": [], "created_at": now()})
        ensure_app(uid, sid); return {"ok": True}
    @app.delete("/api/me/saved/<sid>")
    @need("applicant")
    def unsave_scheme(sid): D().saved.delete_one({"user_id": g.user["id"], "scheme_id": sid}); return {"ok": True}
    @app.put("/api/me/saved/<sid>/docs")
    @need("applicant")
    def saved_docs(sid):
        s = sch(sid); uid = g.user["id"]; av = body().get("available")
        if not s: return err("Unknown scheme.", 404)
        if not D().saved.find_one({"user_id": uid, "scheme_id": sid}, NP): return err("Save the scheme first.", 400)
        if not isinstance(av, list) or any(x not in s["documents"] for x in av): return err("available must be a list of this scheme's documents.")
        D().saved.update_one({"user_id": uid, "scheme_id": sid}, {"$set": {"docs_available": av}}); return {"ok": True}
    @app.get("/api/me/applications")
    @need("applicant")
    def apps_list():
        out = []
        for a in D().applications.find({"user_id": g.user["id"]}, NP):
            s = sch(a["scheme_id"]); out.append({**a, "scheme_name": s["name"] if s else a["scheme_id"]})
        return jsonify({"stages": [{"id": i, "label": l} for i, l in STAGES], "applications": out})
    @app.put("/api/me/applications/<sid>")
    @need("applicant")
    def app_update(sid):
        if not sch(sid): return err("Unknown scheme.", 404)
        d = body(); uid = g.user["id"]; a = ensure_app(uid, sid); up = {}
        if "notes" in d:
            if len(str(d["notes"])) > 1000: return err("Notes can be at most 1000 characters.")
            up["notes"] = str(d["notes"])
        if d.get("submitted_date") not in (None, ""):
            try: dt.date.fromisoformat(str(d["submitted_date"]))
            except ValueError: return err("Submission date must look like 2026-11-30.")
            up["submitted_date"] = str(d["submitted_date"])
        elif "submitted_date" in d: up["submitted_date"] = None
        if up: D().applications.update_one({"id": a["id"]}, {"$set": {**up, "updated_at": now()}})
        if d.get("stage") and d["stage"] != a["stage"]:
            if d["stage"] not in STAGE_IDS: return err("Unknown stage.")
            set_stage(a, d["stage"], "user-reported", d.get("history_note"))
        return {"ok": True}

    # ---------- partner registration ----------
    def partner_doc(uid): return D().partners.find_one({"owner_user_id": uid}, NP)
    @app.get("/api/partner/profile")
    @need("partner")
    def pp_get():
        p = partner_doc(g.user["id"]); return {"partner": p, "types": PTYPES}
    @app.put("/api/partner/profile")
    @need("partner")
    def pp_put():
        d = body(); e = {}; ids = {s["id"] for s in D().schemes.find({}, NP)}
        name = str(d.get("name", "")).strip(); typ = d.get("type"); st = str(d.get("state", "")).strip(); di = str(d.get("district", "")).strip(); em = str(d.get("contact_email", "")).strip(); web = str(d.get("website", "") or "").strip()
        if not 2 <= len(name) <= 120: e["name"] = "2 to 120 characters"
        if typ not in PTYPES: e["type"] = "Choose a type"
        if not st: e["state"] = "Required"
        if not di: e["district"] = "Required"
        if not EMAIL.match(em): e["contact_email"] = "Enter a valid email"
        if web and not URL.match(web): e["website"] = "Must start with http:// or https://"
        sc = d.get("schemes", []); 
        if not isinstance(sc, list) or any(x not in ids for x in sc): e["schemes"] = "Choose from existing schemes"
        locs = [l for l in d.get("operating_locations", []) if isinstance(l, dict) and l.get("state") and l.get("district")][:20]
        docs = [x for x in d.get("verification_docs", []) if isinstance(x, dict) and str(x.get("label", "")).strip() and str(x.get("reference", "")).strip()][:10]
        if not docs: e["verification_docs"] = "Add at least one verification reference (e.g. RBI licence number or official page URL)"
        if e: return err("Please correct the highlighted fields.", 400, fields=e)
        doc = {"name": name, "type": typ, "state": st, "district": di, "address": str(d.get("address", ""))[:300], "operating_locations": [{"state": str(l["state"]), "district": str(l["district"])} for l in locs],
               "contact_email": em, "contact_phone": str(d.get("contact_phone", ""))[:20], "website": web or None, "schemes": sc, "services": [str(x)[:60] for x in d.get("services", [])[:10]],
               "verification_docs": [{"label": str(x["label"])[:80], "reference": str(x["reference"])[:300]} for x in docs],
               "status": "pending", "verified": False, "sample": False, "updated_at": now()}
        old = partner_doc(g.user["id"])
        if old: D().partners.update_one({"owner_user_id": g.user["id"]}, {"$set": doc})  # any edit returns the profile to admin review
        else: D().partners.insert_one({**doc, "pid": nid(), "owner_user_id": g.user["id"], "created_at": now()})
        return {"partner": partner_doc(g.user["id"]), "message": "Saved. Your institution is pending admin review and is not shown as verified."}

    # ---------- partner match ----------
    @app.post("/api/me/partners/match")
    @need("applicant")
    def match():
        d = body(); p = prof(g.user["id"]); sid = d.get("scheme_id"); st = (d.get("state") or p.get("state") or "").lower(); di = (d.get("district") or p.get("district") or "").lower(); typ = d.get("type")
        out = []
        for x in visible_partners():
            if sid and sid not in (x.get("schemes") or []): continue
            if typ and x.get("type") != typ: continue
            locs = {((x.get("state") or "").lower(), (x.get("district") or "").lower())} | {(l["state"].lower(), l["district"].lower()) for l in x.get("operating_locations") or []}
            state_m = any(s == st for s, _ in locs) if st else False; dist_m = (st, di) in locs if st and di else False
            if st and not state_m: continue
            o = pub_partner(x); o["match"] = {"district": dist_m, "state": state_m, "scheme_supported": bool(sid)}
            out.append((2 * dist_m + state_m + (1 if o["can_receive_requests"] else 0), o))
        out.sort(key=lambda t: -t[0])
        return jsonify([o for _, o in out])

    # ---------- consent sharing ----------
    def snapshot(uid, fields):
        p = prof(uid); data, na = [], []
        for f in fields:
            v = g.user["email"] if f == "contact_email" else p.get(f)
            (na.append(f) if v in (None, "") else data.append({"field": f, "label": LABELS[f], "value": v}))
        return data, na
    def fields_ok(f): return isinstance(f, list) and f and all(x in SHARE_FIELDS for x in f)
    @app.get("/api/share/fields")
    def share_fields(): return jsonify([{"field": k, "label": LABELS[k]} for k in SHARE_FIELDS])
    @app.post("/api/me/share-preview")
    @need("applicant")
    def share_preview():
        f = body().get("fields")
        if not fields_ok(f): return err("Choose at least one valid field to share.")
        data, na = snapshot(g.user["id"], f); return {"will_share": data, "not_in_profile": [LABELS[x] for x in na]}
    @app.post("/api/me/requests")
    @need("applicant")
    def req_create():
        d = body(); uid = g.user["id"]; f = d.get("fields"); msg = str(d.get("message", ""))
        if d.get("consent") is not True: return err("Explicit consent is required before sharing your information.")
        if not fields_ok(f): return err("Choose at least one valid field to share.")
        if len(msg) > 500: return err("Message can be at most 500 characters.")
        pt = next((x for x in D().partners.find({}, NP) if x.get("pid") == d.get("partner_pid")), None)
        if not pt or pt.get("status") != "approved" or not pt.get("owner_user_id"): return err("This partner cannot receive requests (sample, pending, or without a registered account).", 400)
        if not sch(d.get("scheme_id")): return err("Choose a valid scheme.")
        if any(r["status"] != "withdrawn" for r in D().requests.find({"user_id": uid, "partner_pid": pt["pid"], "scheme_id": d["scheme_id"]}, NP)): return err("You already have an active request to this partner for this scheme.", 409)
        data, _ = snapshot(uid, f)
        cons = D().consents.find_one({"user_id": uid, "partner_pid": pt["pid"], "status": "active"}, NP)
        if cons: D().consents.update_one({"id": cons["id"]}, {"$set": {"fields": f, "updated_at": now()}})
        else: cons = {"id": nid(), "user_id": uid, "partner_pid": pt["pid"], "fields": f, "status": "active", "created_at": now()}; D().consents.insert_one(dict(cons))
        r = {"id": nid(), "user_id": uid, "partner_pid": pt["pid"], "scheme_id": d["scheme_id"], "consent_id": cons["id"], "message": msg, "status": "submitted", "shared_fields": f, "shared_data": data, "responses": [], "created_at": now(), "updated_at": now()}
        D().requests.insert_one(dict(r)); notify(pt["owner_user_id"], f"New applicant request for {sch(d['scheme_id'])['name']}", "partner-requests")
        return r, 201
    def req_view(r):
        pt = next((x for x in D().partners.find({}, NP) if x.get("pid") == r["partner_pid"]), {}); s = sch(r["scheme_id"]) or {}
        c = D().consents.find_one({"id": r["consent_id"]}, NP) or {}
        return {**{k: r[k] for k in ("id", "partner_pid", "scheme_id", "message", "status", "shared_fields", "responses", "created_at")}, "partner_name": pt.get("name"), "scheme_name": s.get("name"), "consent_id": r["consent_id"], "consent_status": c.get("status")}
    @app.get("/api/me/requests")
    @need("applicant")
    def req_list(): return jsonify([req_view(r) for r in D().requests.find({"user_id": g.user["id"]}, NP)])
    @app.post("/api/me/requests/<rid>/withdraw")
    @need("applicant")
    def req_withdraw(rid):
        r = D().requests.find_one({"id": rid, "user_id": g.user["id"]}, NP)
        if not r: return err("Request not found.", 404)
        D().requests.update_one({"id": rid}, {"$set": {"status": "withdrawn", "shared_data": None, "updated_at": now()}}); return {"ok": True}
    @app.post("/api/me/consents/<cid>/withdraw")
    @need("applicant")
    def consent_withdraw(cid):
        c = D().consents.find_one({"id": cid, "user_id": g.user["id"]}, NP)
        if not c: return err("Consent not found.", 404)
        D().consents.update_one({"id": cid}, {"$set": {"status": "withdrawn", "withdrawn_at": now()}})
        for r in D().requests.find({"consent_id": cid}, NP): D().requests.update_one({"id": r["id"]}, {"$set": {"status": "withdrawn", "shared_data": None, "updated_at": now()}})
        return {"ok": True, "note": "Access is removed on SchemeMate. Data a partner already copied outside SchemeMate cannot be recalled by this prototype."}

    # ---------- partner inbox ----------
    RESP = ("viewed", "contacted", "need_more_info", "declined", "invited_to_apply")
    def my_partner():
        p = partner_doc(g.user["id"]); return p if p and p.get("status") == "approved" else None
    @app.get("/api/partner/requests")
    @need("partner")
    def pr_list():
        p = my_partner()
        if not p: return err("Your institution profile must be approved by an admin before you can see applicant requests.", 403)
        out = []
        for r in D().requests.find({"partner_pid": p["pid"]}, NP):
            c = D().consents.find_one({"id": r["consent_id"]}, NP) or {}
            if r["status"] == "withdrawn" or c.get("status") != "active": continue
            s = sch(r["scheme_id"]) or {}
            out.append({"id": r["id"], "scheme_name": s.get("name"), "message": r["message"], "status": r["status"], "created_at": r["created_at"], "shared_data": r["shared_data"], "responses": r["responses"]})
        return jsonify(out)
    @app.post("/api/partner/requests/<rid>/respond")
    @need("partner")
    def pr_respond(rid):
        p = my_partner()
        if not p: return err("Your institution profile must be approved first.", 403)
        r = D().requests.find_one({"id": rid, "partner_pid": p["pid"]}, NP)
        if not r or r["status"] == "withdrawn": return err("Request not found.", 404)
        d = body(); st = d.get("status"); m = str(d.get("message", "")).strip()
        if st not in RESP: return err("Status must be one of: " + ", ".join(RESP))
        if st != "viewed" and not m: return err("Add a short message for the applicant.")
        if len(m) > 1000: return err("Message can be at most 1000 characters.")
        D().requests.update_one({"id": rid}, {"$set": {"status": st, "responses": list(r["responses"]) + [{"status": st, "message": m, "at": now(), "by": p["name"]}], "updated_at": now()}})
        a = D().applications.find_one({"user_id": r["user_id"], "scheme_id": r["scheme_id"]}, NP)
        if a and st == "need_more_info" and a["stage"] not in ("approved", "rejected", "withdrawn"): set_stage(a, "info_requested", "partner-reported", m)
        elif a and st != "viewed": add_note(a, f"{p['name']}: {st.replace('_', ' ')}. {m}")
        if st != "viewed": notify(r["user_id"], f"{p['name']} replied to your request: {st.replace('_', ' ')}", "dashboard")
        return {"ok": True}

    # ---------- admin ----------
    @app.get("/api/admin/overview")
    @need("admin")
    def adm_over():
        ps = [p for p in D().partners.find({}, NP) if not p.get("sample")]
        return {"partners": {k: sum(p.get("status") == k for p in ps) for k in ("pending", "approved", "rejected")}, "schemes": len(list(D().schemes.find({}, NP))), "updates": len(list(D().scheme_updates.find({}, NP)))}
    @app.get("/api/admin/partners")
    @need("admin")
    def adm_partners():
        out = []
        for p in D().partners.find({}, NP):
            if p.get("sample") or (request.args.get("status") and p.get("status") != request.args["status"]): continue
            o = D().users.find_one({"id": p.get("owner_user_id")}, NP) or {}
            out.append({**p, "owner_email": o.get("email")})
        return jsonify(out)
    @app.post("/api/admin/partners/<pid>/decision")
    @need("admin")
    def adm_decide(pid):
        p = next((x for x in D().partners.find({}, NP) if x.get("pid") == pid and not x.get("sample")), None); d = body()
        if not p: return err("Partner not found.", 404)
        if d.get("decision") not in ("approve", "reject"): return err("Decision must be approve or reject.")
        ok = d["decision"] == "approve"
        D().partners.update_one({"pid": pid}, {"$set": {"status": "approved" if ok else "rejected", "verified": ok, "reviewed_by": g.user["id"], "reviewed_at": now(), "review_note": str(d.get("note", ""))[:500]}})
        if p.get("owner_user_id"): notify(p["owner_user_id"], "Your institution profile was " + ("approved" if ok else "rejected") + (": " + str(d.get("note", "")) if d.get("note") else ""), "partner-portal")
        return {"ok": True}
    @app.put("/api/admin/schemes/<sid>")
    @need("admin")
    def adm_scheme(sid):
        old = sch(sid); d = body()
        if not old: return err("Unknown scheme.", 404)
        new = dict(old)
        for k, mx in (("name", 150), ("summary", 1000), ("application_period", 200)):
            if k in d:
                v = str(d[k] or "").strip()
                if (k != "application_period" and not v) or len(v) > mx: return err(f"{k} is required and at most {mx} characters." if k != "application_period" else "application_period is at most 200 characters.")
                new[k] = v or None
        if "source" in d:
            if not URL.match(str(d["source"])): return err("Source must be an http(s) URL.")
            new["source"] = d["source"]
        if "documents" in d:
            if not isinstance(d["documents"], list) or not 1 <= len(d["documents"]) <= 30 or any(not str(x).strip() or len(str(x)) > 120 for x in d["documents"]): return err("documents must be 1 to 30 short strings.")
            new["documents"] = [str(x).strip() for x in d["documents"]]
        if "rules" in d:
            m = check_rules(d["rules"])
            if m: return err(m)
            new["rules"] = d["rules"]
        ch = diff_scheme(old, new); mark = d.get("mark_verified") is True; note = str(d.get("note", "")).strip()
        if not ch and not mark: return err("No changes to save. Tick 'verified against the official source' to record a verification.")
        if len(note) < 5: return err("Add a note stating what official source or announcement this change is based on.")
        today = dt.date.today().isoformat()
        if mark: new["last_verified"] = today
        D().schemes.update_one({"id": sid}, {"$set": {k: new.get(k) for k in ("name", "summary", "source", "application_period", "documents", "rules", "last_verified")}})
        D().scheme_updates.insert_one({"id": nid(), "scheme_id": sid, "scheme_name": new["name"], "date": today, "changes": ch, "note": note, "source_url": new["source"], "verified_by_admin": mark, "created_at": now()})
        for sv in D().saved.find({"scheme_id": sid}, NP): notify(sv["user_id"], f"Update on {new['name']}: " + (", ".join(c["field"] for c in ch) if ch else "re-verified against official source"), "updates")
        return {"ok": True, "changes": ch}

    # ---------- updates + notifications + dashboard ----------
    ups = lambda sids=None, limit=50: sorted([u for u in D().scheme_updates.find({}, NP) if sids is None or u["scheme_id"] in sids], key=lambda u: u["created_at"], reverse=True)[:limit]
    @app.get("/api/updates")
    def updates_list():
        s = request.args.get("scheme"); return jsonify(ups({s} if s else None))
    @app.get("/api/me/updates")
    @need("applicant")
    def my_updates(): return jsonify(ups({sv["scheme_id"] for sv in D().saved.find({"user_id": g.user["id"]}, NP)}))
    @app.get("/api/me/notifications")
    @need()
    def notes_list(): return jsonify(sorted(D().notifications.find({"user_id": g.user["id"]}, NP), key=lambda n: n["created_at"], reverse=True)[:50])
    @app.post("/api/me/notifications/read")
    @need()
    def notes_read():
        for n in D().notifications.find({"user_id": g.user["id"], "read": False}, NP): D().notifications.update_one({"id": n["id"]}, {"$set": {"read": True}})
        return {"ok": True}
    @app.get("/api/me/dashboard")
    @need("applicant")
    def dashboard():
        uid = g.user["id"]; p = prof(uid); m = missing(p); total = 5 + 2
        return {"profile_complete": not m, "profile_percent": round(100 * (total - len(m)) / total), "name": g.user["name"],
                "saved": len(list(D().saved.find({"user_id": uid}, NP))), "requests": len(list(D().requests.find({"user_id": uid}, NP))),
                "applications": len(list(D().applications.find({"user_id": uid}, NP))), "unread": len(list(D().notifications.find({"user_id": uid, "read": False}, NP)))}
    return {"optional_user": optional_user, "profile_of": prof}
