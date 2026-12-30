import sys, os, unittest
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from data import SCHEMES
from engine import evaluate, emi
S = {s["id"]: s for s in SCHEMES}
st = lambda sid, p: evaluate(S[sid], p)["status"]

class Eligibility(unittest.TestCase):
    def test_woman_new_business_2M(self):
        p = {"category": "entrepreneur", "age": 30, "gender": "Female", "business_stage": "new", "loan_amount": 2000000}
        self.assertEqual(st("standup", p), "eligible"); self.assertEqual(st("pmegp", p), "eligible"); self.assertEqual(st("mudra", p), "not_eligible")
    def test_small_loan_mudra(self):
        self.assertEqual(st("mudra", {"category": "entrepreneur", "age": 25, "loan_amount": 300000}), "eligible")
    def test_underage(self):
        self.assertEqual(st("mudra", {"category": "entrepreneur", "age": 17, "loan_amount": 100000}), "not_eligible")
    def test_general_male_fails_standup(self):
        p = {"category": "entrepreneur", "age": 40, "gender": "Male", "social_category": "General", "business_stage": "new", "loan_amount": 2000000}
        self.assertEqual(st("standup", p), "not_eligible")
    def test_missing_info_is_possible_not_eligible(self):
        self.assertEqual(st("standup", {"category": "entrepreneur", "age": 30}), "possibly_eligible")
    def test_sc_male_passes_social_rule(self):
        p = {"category": "entrepreneur", "age": 40, "gender": "Male", "social_category": "SC", "business_stage": "new", "loan_amount": 2000000}
        self.assertEqual(st("standup", p), "eligible")
    def test_student_income_limit(self):
        base = {"category": "student", "admitted": True}
        self.assertEqual(st("csis", {**base, "annual_family_income": 400000}), "eligible")
        self.assertEqual(st("csis", {**base, "annual_family_income": 450001}), "not_eligible")
        self.assertEqual(st("csis", {"category": "student", "admitted": False, "annual_family_income": 1}), "not_eligible")
        self.assertEqual(st("vidyalaxmi", base), "eligible")
    def test_wrong_category(self):
        self.assertEqual(st("csis", {"category": "entrepreneur"}), "not_eligible")
    def test_bad_number_is_unknown(self):
        self.assertEqual(st("mudra", {"category": "entrepreneur", "age": "abc", "loan_amount": 1}), "possibly_eligible")

class Emi(unittest.TestCase):
    def test_known_value(self):
        r = emi(100000, 12, 12); self.assertAlmostEqual(r["emi"], 8884.88, 2); self.assertAlmostEqual(r["total_interest"], 6618.55, 1)
    def test_zero_rate(self): self.assertEqual(emi(120000, 0, 12)["emi"], 10000)
    def test_invalid(self):
        for a in [(0, 10, 12), (1000, -1, 12), (1000, 10, 0)]:
            with self.assertRaises(ValueError): emi(*a)

if __name__ == "__main__": unittest.main()
