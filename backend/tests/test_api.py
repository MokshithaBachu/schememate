import sys, os, unittest
os.environ.pop("ANTHROPIC_API_KEY", None); os.environ["ADMIN_TOKEN"] = "tok"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.dirname(__file__))
from unittest import mock
from app import create_app, seed
from fake_db import FakeDB

class Api(unittest.TestCase):
    def setUp(self):
        db = FakeDB(); seed(db); self.c = create_app(db).test_client()
    def test_schemes_and_docs(self):
        self.assertEqual(len(self.c.get("/api/schemes").json), 5)
        self.assertIn("Identity proof", self.c.get("/api/documents?scheme=mudra").json)
        self.assertEqual(self.c.get("/api/documents?scheme=nope").status_code, 404)
    def test_eligibility_flow(self):
        r = self.c.post("/api/eligibility", json={"category": "entrepreneur", "age": 30, "gender": "Female", "business_stage": "new", "loan_amount": 2000000})
        self.assertEqual(r.status_code, 200); self.assertEqual(r.json[0]["status"], "eligible")
        self.assertEqual(self.c.post("/api/eligibility", json={}).status_code, 400)
        self.assertEqual(self.c.post("/api/eligibility", data="junk").status_code, 400)
        r = self.c.post("/api/eligibility", json={"category": "student", "admitted": True, "annual_family_income": 300000})
        self.assertEqual({x["id"] for x in r.json}, {"csis", "vidyalaxmi"})
    def test_emi(self):
        self.assertAlmostEqual(self.c.post("/api/emi", json={"principal": "100000", "rate": "12", "months": "12"}).json["emi"], 8884.88, 2)
        for bad in [{}, {"principal": "x", "rate": 1, "months": 1}, {"principal": -5, "rate": 1, "months": 5}, {"principal": 1000, "rate": 1, "months": 9999}, {"principal": "nan", "rate": 1, "months": 5}]:
            self.assertEqual(self.c.post("/api/emi", json=bad).status_code, 400, bad)
    def test_partner_filters(self):
        self.assertEqual(len(self.c.get("/api/partners?state=karnataka").json), 1)
        self.assertEqual(len(self.c.get("/api/partners?state=Karnataka&district=Belagavi&scheme=csis").json), 1)
        self.assertEqual(len(self.c.get("/api/partners?state=Karnataka&district=Pune").json), 0)
        self.assertEqual(len(self.c.get("/api/partners?scheme=csis").json), 1)
        self.assertTrue(all(p["sample"] for p in self.c.get("/api/partners").json))
        self.assertIn("Pune", self.c.get("/api/locations").json["Maharashtra"])
    def test_partner_admin(self):
        d = {"name": "X", "type": "bank", "state": "Goa", "district": "North Goa"}
        self.assertEqual(self.c.post("/api/partners", json=d).status_code, 401)
        self.assertEqual(self.c.post("/api/partners", json=d, headers={"X-Admin-Token": "tok"}).status_code, 201)
        self.assertEqual(self.c.post("/api/partners", json={"name": "X"}, headers={"X-Admin-Token": "tok"}).status_code, 400)
    def test_chat_without_key(self):
        r = self.c.post("/api/chat", json={"message": "Tell me about Mudra"}).json
        self.assertEqual(r["mode"], "keyword"); self.assertIn("mudra.org.in", r["reply"])
        self.assertEqual(self.c.post("/api/chat", json={"message": ""}).status_code, 400)
    def test_chat_with_key_mocked(self):
        os.environ["ANTHROPIC_API_KEY"] = "k"
        try:
            ok = mock.Mock(); ok.json.return_value = {"content": [{"text": "hi"}]}
            with mock.patch("app.requests.post", return_value=ok): self.assertEqual(self.c.post("/api/chat", json={"message": "x"}).json["mode"], "ai")
            with mock.patch("app.requests.post", side_effect=Exception("down")): self.assertEqual(self.c.post("/api/chat", json={"message": "mudra"}).json["mode"], "keyword-fallback")
        finally: os.environ.pop("ANTHROPIC_API_KEY")
    def test_db_down_message(self):
        app = create_app(None)
        with mock.patch("app.connect_db", side_effect=Exception("refused")):
            r = app.test_client().get("/api/schemes"); self.assertEqual(r.status_code, 503); self.assertIn("MongoDB", r.json["error"])
if __name__ == "__main__": unittest.main()
