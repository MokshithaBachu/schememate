import sys, os, unittest
os.environ.pop("ANTHROPIC_API_KEY", None)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..")); sys.path.insert(0, os.path.dirname(__file__))
from app import create_app, seed
from fake_db import FakeDB

class Journey(unittest.TestCase):
    def setUp(self):
        os.environ["ADMIN_EMAIL"] = "admin@test.in"; os.environ["ADMIN_PASSWORD"] = "adminpass1"
        self.db = FakeDB(); seed(self.db); self.c = create_app(self.db).test_client()
    def tearDown(self): os.environ.pop("ADMIN_EMAIL"); os.environ.pop("ADMIN_PASSWORD")
    def reg(self, email, role="applicant", name="Test User"):
        r = self.c.post("/api/auth/register", json={"email": email, "password": "password1", "name": name, "role": role}); self.assertEqual(r.status_code, 201); return {"Authorization": "Bearer " + r.json["token"]}
    def login_admin(self): return {"Authorization": "Bearer " + self.c.post("/api/auth/login", json={"email": "admin@test.in", "password": "adminpass1"}).json["token"]}
    PROFILE = {"name": "Asha", "age": 30, "state": "Karnataka", "district": "Belagavi", "category": "entrepreneur", "gender": "Female", "business_stage": "new", "loan_amount": 2000000, "phone": "9876543210", "annual_family_income": 300000}

    def test_auth_rules(self):
        self.assertEqual(self.c.post("/api/auth/register", json={"email": "bad", "password": "password1", "name": "Xx"}).status_code, 400)
        self.assertEqual(self.c.post("/api/auth/register", json={"email": "a@b.in", "password": "short", "name": "Xx"}).status_code, 400)
        self.assertEqual(self.c.post("/api/auth/register", json={"email": "a@b.in", "password": "password1", "name": "Xx", "role": "admin"}).status_code, 400)
        self.reg("a@b.in"); self.assertEqual(self.c.post("/api/auth/register", json={"email": "A@B.in", "password": "password1", "name": "Xx"}).status_code, 409)
        self.assertEqual(self.c.post("/api/auth/login", json={"email": "a@b.in", "password": "wrong"}).status_code, 401)
        self.assertNotIn("password_hash", str(self.c.get("/api/auth/me", headers=self.reg("c@d.in")).json))
        self.assertEqual(self.c.get("/api/me/profile").status_code, 401)
        self.assertEqual(self.c.get("/api/me/profile", headers={"Authorization": "Bearer junk"}).status_code, 401)
    def test_role_access(self):
        a, p, ad = self.reg("a@x.in"), self.reg("p@x.in", "partner"), self.login_admin()
        self.assertEqual(self.c.get("/api/me/profile", headers=p).status_code, 403)
        self.assertEqual(self.c.get("/api/partner/profile", headers=a).status_code, 403)
        self.assertEqual(self.c.get("/api/admin/partners", headers=a).status_code, 403)
        self.assertEqual(self.c.get("/api/admin/partners", headers=ad).status_code, 200)
    def test_profile_validation_and_eligibility(self):
        h = self.reg("a@x.in")
        r = self.c.put("/api/me/profile", json={"age": 5, "phone": "12", "category": "x"}, headers=h); self.assertEqual(r.status_code, 400); self.assertEqual(set(r.json["fields"]), {"age", "phone", "category"})
        self.assertEqual(self.c.post("/api/me/eligibility", headers=h, json={}).status_code, 400)  # incomplete passport
        self.assertEqual(self.c.put("/api/me/profile", json=self.PROFILE, headers=h).status_code, 200)
        r = self.c.post("/api/me/eligibility", headers=h, json={}).json
        st = {x["id"]: x["status"] for x in r["results"]}
        self.assertEqual(st, {"standup": "eligible", "pmegp": "eligible", "mudra": "not_eligible"}); self.assertEqual(r["counts"]["eligible"], 2)
        self.assertTrue(all("result" in q for q in r["results"][0]["rules"]))
        self.assertEqual(len(self.c.post("/api/me/eligibility?all=1", headers=h, json={}).json["results"]), 5)
    def test_gap_saved_applications(self):
        h = self.reg("a@x.in"); self.c.put("/api/me/profile", json=self.PROFILE, headers=h)
        g = self.c.get("/api/me/gap/standup", headers=h).json
        self.assertEqual(g["readiness"]["percent"], round(100 * 5 / 11)); self.assertIn("NOT a loan approval", g["readiness"]["basis"]); self.assertFalse(g["saved"])
        self.assertEqual(self.c.put("/api/me/saved/standup/docs", json={"available": []}, headers=h).status_code, 400)  # must save first
        self.c.put("/api/me/saved/standup", headers=h)
        self.assertEqual(self.c.put("/api/me/saved/standup/docs", json={"available": ["Identity proof", "bogus"]}, headers=h).status_code, 400)
        self.c.put("/api/me/saved/standup/docs", json={"available": ["Identity proof", "Address proof"]}, headers=h)
        self.assertEqual(self.c.get("/api/me/gap/standup", headers=h).json["readiness"]["done"], 7)
        self.c.post("/api/me/eligibility", headers=h, json={})
        apps = self.c.get("/api/me/applications", headers=h).json["applications"]; self.assertEqual(apps[0]["stage"], "eligibility_checked"); self.assertFalse(apps[0]["verified_by_official_integration"])
        self.assertEqual(self.c.put("/api/me/applications/standup", json={"stage": "nope"}, headers=h).status_code, 400)
        self.assertEqual(self.c.put("/api/me/applications/standup", json={"submitted_date": "31-12"}, headers=h).status_code, 400)
        self.assertEqual(self.c.put("/api/me/applications/standup", json={"stage": "submitted", "submitted_date": "2026-11-30", "notes": "filed"}, headers=h).status_code, 200)
        a = self.c.get("/api/me/applications", headers=h).json["applications"][0]; self.assertEqual((a["stage"], a["status_source"], len(a["history"])), ("submitted", "user-reported", 3))
        self.c.delete("/api/me/saved/standup", headers=h); self.assertEqual(self.c.get("/api/me/saved", headers=h).json, [])
    def test_partner_registration_consent_and_privacy(self):
        a, b, p, ad = self.reg("a@x.in"), self.reg("b@x.in", name="Other Person"), self.reg("p@x.in", "partner", "Bank Rep"), self.login_admin()
        self.c.put("/api/me/profile", json=self.PROFILE, headers=a)
        form = {"name": "Demo Registered Bank", "type": "bank", "state": "Karnataka", "district": "Belagavi", "contact_email": "loans@bank.test", "schemes": ["standup", "mudra"], "services": ["MSME loans"], "verification_docs": [{"label": "Licence", "reference": "REF-123"}], "operating_locations": [{"state": "Karnataka", "district": "Dharwad"}]}
        self.assertEqual(self.c.put("/api/partner/profile", json={**form, "verification_docs": []}, headers=p).status_code, 400)
        self.assertEqual(self.c.put("/api/partner/profile", json={**form, "website": "ftp://x"}, headers=p).status_code, 400)
        r = self.c.put("/api/partner/profile", json=form, headers=p).json; pid = r["partner"]["pid"]; self.assertEqual((r["partner"]["status"], r["partner"]["verified"]), ("pending", False))
        # pending partner: hidden from public + match, cannot receive, cannot see inbox
        self.assertNotIn(pid, [x["pid"] for x in self.c.get("/api/partners").json])
        self.assertNotIn(pid, [x["pid"] for x in self.c.post("/api/me/partners/match", json={"scheme_id": "standup"}, headers=a).json])
        req = {"partner_pid": pid, "scheme_id": "standup", "fields": ["name", "age"], "consent": True}
        self.assertEqual(self.c.post("/api/me/requests", json=req, headers=a).status_code, 400)
        self.assertEqual(self.c.get("/api/partner/requests", headers=p).status_code, 403)
        self.assertEqual(self.c.post("/api/admin/partners/%s/decision" % pid, json={"decision": "approve"}, headers=p).status_code, 403)
        self.assertEqual(self.c.post("/api/admin/partners/%s/decision" % pid, json={"decision": "approve", "note": "ok"}, headers=ad).status_code, 200)
        m = self.c.post("/api/me/partners/match", json={"scheme_id": "standup"}, headers=a).json; self.assertEqual(m[0]["pid"], pid); self.assertTrue(m[0]["match"]["district"] and m[0]["can_receive_requests"])
        self.assertNotIn("owner_user_id", m[0]); self.assertNotIn("verification_docs", m[0])
        self.assertEqual(self.c.post("/api/me/partners/match", json={"scheme_id": "pmegp"}, headers=a).json, [])  # no partner supports this scheme
        sample = [x for x in self.c.get("/api/partners").json if x["sample"]][0]
        self.assertEqual(self.c.post("/api/me/requests", json={**req, "partner_pid": sample["pid"]}, headers=a).status_code, 400)  # sample cannot receive
        self.assertEqual(self.c.post("/api/me/requests", json={**req, "consent": False}, headers=a).status_code, 400)
        self.assertEqual(self.c.post("/api/me/requests", json={**req, "fields": ["password_hash"]}, headers=a).status_code, 400)
        pv = self.c.post("/api/me/share-preview", json={"fields": ["name", "age", "assistance_needed"]}, headers=a).json
        self.assertEqual({x["field"] for x in pv["will_share"]}, {"name", "age"}); self.assertEqual(pv["not_in_profile"], ["Assistance requirements"])
        r = self.c.post("/api/me/requests", json=req, headers=a); self.assertEqual(r.status_code, 201); rid = r.json["id"]
        self.assertEqual(self.c.post("/api/me/requests", json=req, headers=a).status_code, 409)
        inbox = self.c.get("/api/partner/requests", headers=p).json; self.assertEqual(len(inbox), 1)
        self.assertEqual({x["field"] for x in inbox[0]["shared_data"]}, {"name", "age"}); self.assertNotIn("a@x.in", str(inbox)); self.assertNotIn("9876543210", str(inbox)); self.assertNotIn("Karnataka", str(inbox[0]["shared_data"]))
        self.assertEqual(self.c.get("/api/me/requests", headers=b).json, [])  # other applicant sees nothing
        self.assertEqual(self.c.post("/api/me/requests/%s/withdraw" % rid, headers=b).status_code, 404)
        # partner response -> applicant dashboard, application note (stage unchanged for plain contact)
        self.c.put("/api/me/saved/standup", headers=a)
        self.assertEqual(self.c.post("/api/partner/requests/%s/respond" % rid, json={"status": "contacted"}, headers=p).status_code, 400)
        self.c.post("/api/partner/requests/%s/respond" % rid, json={"status": "need_more_info", "message": "Send income proof"}, headers=p)
        ap = self.c.get("/api/me/applications", headers=a).json["applications"][0]; self.assertEqual((ap["stage"], ap["status_source"]), ("info_requested", "partner-reported"))
        self.assertEqual(self.c.get("/api/me/requests", headers=a).json[0]["responses"][0]["message"], "Send income proof")
        self.assertEqual(len(self.c.get("/api/me/notifications", headers=a).json), 1)
        # withdraw consent -> partner loses access, data wiped
        cid = self.c.get("/api/me/requests", headers=a).json[0]["consent_id"]
        self.assertEqual(self.c.post("/api/me/consents/%s/withdraw" % cid, headers=b).status_code, 404)
        self.assertEqual(self.c.post("/api/me/consents/%s/withdraw" % cid, headers=a).status_code, 200)
        self.assertEqual(self.c.get("/api/partner/requests", headers=p).json, []); self.assertIsNone(self.db.requests.d[0]["shared_data"])
        # editing an approved partner profile returns it to pending
        self.c.put("/api/partner/profile", json=form, headers=p); self.assertEqual(self.c.get("/api/partner/profile", headers=p).json["partner"]["status"], "pending")
    def test_scheme_change_tracker(self):
        a, ad = self.reg("a@x.in"), self.login_admin(); self.c.put("/api/me/saved/mudra", headers=a)
        rules = [r for r in self.c.get("/api/schemes").json if r["id"] == "mudra"][0]["rules"]
        self.assertEqual(self.c.put("/api/admin/schemes/mudra", json={"summary": "x"}, headers=a).status_code, 403)
        self.assertEqual(self.c.put("/api/admin/schemes/mudra", json={}, headers=ad).status_code, 400)  # nothing changed
        self.assertEqual(self.c.put("/api/admin/schemes/mudra", json={"application_period": "Open"}, headers=ad).status_code, 400)  # needs note
        bad = [dict(rules[0], op="weird")]; self.assertEqual(self.c.put("/api/admin/schemes/mudra", json={"rules": bad, "note": "test note"}, headers=ad).status_code, 400)
        new = [dict(r) for r in rules]; new[2] = dict(new[2], value=1500000, label="Loan need up to Rs 15 lakh")
        r = self.c.put("/api/admin/schemes/mudra", json={"rules": new, "application_period": "Rolling", "note": "Per official notice", "mark_verified": True}, headers=ad).json
        self.assertEqual({c["kind"] for c in r["changes"]}, {"eligibility", "application_period"})
        up = self.c.get("/api/updates?scheme=mudra").json[0]; self.assertIn("1000000", up["changes"][0]["before"] + up["changes"][1]["before"]); self.assertTrue(up["verified_by_admin"])
        s = [x for x in self.c.get("/api/schemes").json if x["id"] == "mudra"][0]; self.assertIsNotNone(s["last_verified"]); self.assertEqual(s["application_period"], "Rolling")
        self.assertEqual(len(self.c.get("/api/me/updates", headers=a).json), 1); self.assertEqual(len(self.c.get("/api/me/notifications", headers=a).json), 1)
        self.c.post("/api/me/notifications/read", headers=a); self.assertTrue(all(n["read"] for n in self.c.get("/api/me/notifications", headers=a).json))
        self.assertEqual(self.c.get("/api/updates?scheme=pmegp").json, [])  # no invented updates
        seed(self.db); self.assertEqual([x for x in self.c.get("/api/schemes").json if x["id"] == "mudra"][0]["application_period"], "Rolling")  # restart keeps admin edits
    def test_multilingual_chat_fallback(self):
        a = self.reg("a@x.in"); self.c.put("/api/me/profile", json=self.PROFILE, headers=a)
        r = self.c.post("/api/chat", json={"message": "tell me about mudra", "language": "hi"}).json
        self.assertEqual((r["mode"], r["language"]), ("keyword", "hi")); self.assertIn("mudra.org.in", r["reply"]); self.assertIn("अंग्रेज़ी", r["reply"])
        r = self.c.post("/api/chat", json={"message": "ನನಗೆ ಯೋಜನೆ ಬೇಕು", "language": "kn"}).json; self.assertIn("ಲಭ್ಯವಿರುವ", r["reply"]); self.assertIn("Stand-Up India", r["reply"])
        r = self.c.post("/api/chat", json={"message": "suggest", "language": "te", "use_profile": True}, headers=a).json; self.assertIn("Stand-Up India", r["reply"])
        r = self.c.post("/api/chat", json={"message": "suggest", "language": "en", "use_profile": True}).json; self.assertNotIn("look possible", r["reply"])  # anonymous: profile ignored
        r = self.c.post("/api/chat", json={"message": "suggest", "use_profile": False}, headers=a).json; self.assertNotIn("possible from your profile", r["reply"])  # no consent flag: profile ignored
        self.assertEqual(self.c.post("/api/chat", json={"message": "x" * 2000}).status_code, 400)
if __name__ == "__main__": unittest.main()
