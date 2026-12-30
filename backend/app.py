import os, math, re
import requests
from flask import Flask, request, jsonify
from dotenv import load_dotenv
from data import SCHEMES, PARTNERS
from engine import evaluate, emi
from features import register, bootstrap, pub_partner, VISIBLE, nid, now
load_dotenv()

def connect_db():
    from pymongo import MongoClient
    c = MongoClient(os.getenv("MONGO_URI", "mongodb://localhost:27017"), serverSelectionTimeoutMS=4000)
    c.admin.command("ping")  # fail fast with a clear message
    return c[os.getenv("MONGO_DB", "schememate")]

def seed(db):
    for s in SCHEMES:  # insert only if missing, so admin edits are never overwritten on restart
        if not db.schemes.find_one({"id": s["id"]}): db.schemes.insert_one(dict(s))
    if db.partners.count_documents({}) == 0: db.partners.insert_many([dict(p) for p in PARTNERS])
    try: db.users.create_index("email", unique=True)
    except Exception: pass
    bootstrap(db, os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD"))

LANGS = {"en": "English", "hi": "Hindi", "kn": "Kannada", "te": "Telugu"}
T = {  # fixed UI phrases for the non-AI fallback (the stored scheme text itself stays in English)
 "notice": {"en": "AI is not active, so this is stored scheme information in English (not translated).", "hi": "AI अभी चालू नहीं है, इसलिए यह संग्रहीत योजना जानकारी अंग्रेज़ी में है (अनुवादित नहीं)।",
            "kn": "AI ಈಗ ಸಕ್ರಿಯವಾಗಿಲ್ಲ, ಆದ್ದರಿಂದ ಇದು ಸಂಗ್ರಹಿತ ಯೋಜನೆ ಮಾಹಿತಿ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿದೆ (ಅನುವಾದಿಸಲಾಗಿಲ್ಲ).", "te": "AI ప్రస్తుతం పనిచేయడం లేదు, కాబట్టి ఇది నిల్వ చేసిన పథకం సమాచారం ఇంగ్లీష్‌లో ఉంది (అనువదించలేదు)."},
 "nomatch": {"en": "I couldn't match that to a stored scheme. Stored schemes:", "hi": "यह किसी संग्रहीत योजना से मेल नहीं खाया। उपलब्ध योजनाएँ:",
             "kn": "ಇದು ಯಾವುದೇ ಸಂಗ್ರಹಿತ ಯೋಜನೆಗೆ ಹೊಂದಿಕೆಯಾಗಲಿಲ್ಲ. ಲಭ್ಯವಿರುವ ಯೋಜನೆಗಳು:", "te": "ఇది నిల్వ చేసిన ఏ పథకానికీ సరిపోలేదు. అందుబాటులో ఉన్న పథకాలు:"},
 "profile": {"en": "Schemes that look possible from your profile (rule-based, indicative):", "hi": "आपकी प्रोफ़ाइल के आधार पर संभावित योजनाएँ (नियम-आधारित, संकेतात्मक):",
             "kn": "ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಆಧಾರದ ಮೇಲೆ ಸಾಧ್ಯವಿರುವ ಯೋಜನೆಗಳು (ನಿಯಮ-ಆಧಾರಿತ, ಸೂಚಕ):", "te": "మీ ప్రొఫైల్ ఆధారంగా సాధ్యమయ్యే పథకాలు (నియమ ఆధారిత, సూచనాత్మకం):"},
}

def create_app(db=None):
    app = Flask(__name__)
    app.config["DB"] = db
    app.config["SECRET"] = os.getenv("SECRET_KEY", "dev-only-change-me")
    def get_db():
        if app.config["DB"] is None:
            app.config["DB"] = connect_db(); seed(app.config["DB"])
        return app.config["DB"]
    def schemes(): return list(get_db().schemes.find({}, {"_id": 0}))
    feat = register(app, get_db)

    @app.errorhandler(Exception)
    def on_error(e):
        code = getattr(e, "code", None)
        if isinstance(code, int): return jsonify(error=getattr(e, "description", "Request error")), code
        app.logger.exception(e)
        return jsonify(error="Database or server error. Check that MongoDB is running and MONGO_URI is correct."), 503

    def body():
        d = request.get_json(silent=True)
        return d if isinstance(d, dict) else {}

    @app.get("/api/health")
    def health():
        try: get_db(); return {"ok": True, "db": "connected"}
        except Exception: return {"ok": False, "db": "unreachable"}, 503

    @app.get("/api/schemes")
    def list_schemes(): return jsonify(schemes())

    @app.post("/api/eligibility")
    def eligibility():
        p = body()
        if p.get("category") not in ("entrepreneur", "student"): return {"error": "category must be 'entrepreneur' or 'student'"}, 400
        out = [evaluate(s, p) for s in schemes() if s["category"] == p["category"]]
        out.sort(key=lambda x: {"eligible": 0, "possibly_eligible": 1, "not_eligible": 2}[x["status"]])
        try: get_db().searches.insert_one({"category": p["category"], "state": p.get("state")})  # anonymous stats only, no PII
        except Exception: pass
        return jsonify(out)

    def visible(): return [p for p in get_db().partners.find({}, {"_id": 0}) if p.get("status", "sample" if p.get("sample") else "approved") in VISIBLE]
    @app.get("/api/partners")
    def partners():
        a = request.args; out = []
        for p in visible():
            if any(a.get(k) and str(p.get(k, "")).lower() != a[k].lower() for k in ("state", "district", "type")): continue
            if a.get("scheme") and a["scheme"] not in (p.get("schemes") or []): continue
            out.append(pub_partner(p))
        return jsonify(out)

    @app.get("/api/locations")
    def locations():
        out = {}
        for p in visible():
            for st, di in [(p["state"], p["district"])] + [(l["state"], l["district"]) for l in p.get("operating_locations") or []]: out.setdefault(st, set()).add(di)
        return jsonify({k: sorted(v) for k, v in out.items()})

    @app.post("/api/partners")  # legacy admin-token route, kept for backward compatibility
    def add_partner():
        tok = os.getenv("ADMIN_TOKEN", "")
        if not tok or request.headers.get("X-Admin-Token") != tok: return {"error": "unauthorized"}, 401
        d = body()
        for k in ("name", "type", "state", "district"):
            if not d.get(k): return {"error": f"{k} required"}, 400
        d.update(sample=False, status="approved", verified=True, pid=nid()); get_db().partners.insert_one(d); return {"ok": True}, 201

    @app.post("/api/emi")
    def emi_calc():
        d = body()
        try:
            P, r, n = float(d["principal"]), float(d["rate"]), int(float(d["months"]))
            if not all(map(math.isfinite, (P, r))) or P > 1e10 or n > 600 or r > 100: raise ValueError("values out of range")
            return jsonify(emi(P, r, n))
        except (KeyError, TypeError): return {"error": "principal, rate and months are required numbers"}, 400
        except ValueError as e: return {"error": str(e) if "range" in str(e) or "positive" in str(e) else "values must be numbers"}, 400

    @app.get("/api/documents")
    def documents():
        s = get_db().schemes.find_one({"id": request.args.get("scheme")}, {"_id": 0})
        return jsonify(s["documents"]) if s else ({"error": "unknown scheme"}, 404)

    @app.post("/api/chat")
    def chat():
        d = body(); msg = (d.get("message") or "").strip(); lang = d.get("language") if d.get("language") in LANGS else "en"
        if not msg: return {"error": "message required"}, 400
        if len(msg) > 1500: return {"error": "message too long (max 1500 characters)"}, 400
        sc = schemes(); user = feat["optional_user"](); prof = {}
        if d.get("use_profile") is True and user and user["role"] == "applicant": prof = feat["profile_of"](user["id"])  # only with explicit consent flag
        ev = [evaluate(s, prof) for s in sc if not prof.get("category") or s["category"] == prof["category"]] if prof else []
        ctx = "\n".join(f"- {s['name']} (id {s['id']}, for {s['category']}s): {s['summary']} Eligibility rules: " + "; ".join(r["label"] for r in s["rules"]) + ". Documents: " + ", ".join(s["documents"]) +
                        f". Application period: {s.get('application_period') or 'not recorded'}. Last verified: {s.get('last_verified') or 'never (unverified)'}. Official source: {s['source']}" for s in sc)
        key = os.getenv("ANTHROPIC_API_KEY")
        if key:
            sysmsg = ("You are SchemeMate's assistant for Indian government financial schemes. Reply in " + LANGS[lang] + " unless the user clearly writes in English, Hindi, Kannada or Telugu, in which case reply in that language. "
                      "Use simple words. Answer ONLY from the scheme data below. If something is not in the data (benefits, links, dates, partner details), say it is not available and point to the official source. "
                      "Never invent rules, benefits, links or partners. Never promise approval or guaranteed eligibility; the government authority or lender decides.\n" + ctx)
            if prof: sysmsg += "\nThe user consented to share their profile: " + str({k: v for k, v in prof.items() if k not in ("user_id", "phone", "name")}) + "\nRule-based status: " + str([(e["id"], e["status"]) for e in ev])
            try:
                r = requests.post("https://api.anthropic.com/v1/messages", headers={"x-api-key": key, "anthropic-version": "2023-06-01"}, timeout=30,
                    json={"model": os.getenv("AI_MODEL", "claude-sonnet-4-6"), "max_tokens": 700, "system": sysmsg, "messages": [{"role": "user", "content": msg}]})
                r.raise_for_status()
                return {"reply": r.json()["content"][0]["text"], "mode": "ai", "language": lang}
            except Exception as e: app.logger.warning("AI call failed: %s", e)
        words = {w for w in re.findall(r"[a-z]+", msg.lower()) if len(w) > 3 and w not in ("loan", "loans", "scheme", "schemes", "what", "about", "tell", "with")}
        hits = [s for s in sc if words & set(re.findall(r"[a-z]+", (s["name"] + " " + s["summary"]).lower()))]
        parts = []
        if hits:
            parts.append("\n\n".join(f"{s['name']}: {s['summary']}\nRules: " + "; ".join(r["label"] for r in s["rules"]) + "\nDocuments: " + ", ".join(s["documents"]) + f"\nOfficial: {s['source']}" for s in hits[:3]))
        if prof:
            pos = [e["name"] + f" ({e['status'].replace('_', ' ')})" for e in ev if e["status"] != "not_eligible"]
            parts.append(T["profile"][lang] + "\n" + ("\n".join(pos) if pos else "-"))
        if not parts: parts.append(T["nomatch"][lang] + "\n" + "\n".join(s["name"] for s in sc))
        if lang != "en" or not key: parts.append(T["notice"][lang])
        return {"reply": "\n\n".join(parts), "mode": "keyword-fallback" if key else "keyword", "language": lang}
    return app

if __name__ == "__main__":
    a = create_app()
    try:
        d = connect_db(); seed(d); a.config["DB"] = d; print("MongoDB connected, seed data ready.")
    except Exception as e:
        print("WARNING: MongoDB not reachable:", e, "\nStart MongoDB or fix MONGO_URI; the API returns clear errors until then.")
    a.run(port=int(os.getenv("PORT", 5000)), debug=os.getenv("FLASK_DEBUG") == "1")
