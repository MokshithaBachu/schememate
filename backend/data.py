# DEMONSTRATION DATA: scheme facts are summaries; ALWAYS verify on the official portal. last_verified is null until a maintainer checks.
R=lambda f,o,v,l:{"field":f,"op":o,"value":v,"label":l}
SCHEMES=[
{"id":"mudra","name":"PM Mudra Yojana (MUDRA loans)","category":"entrepreneur","source":"https://www.mudra.org.in","last_verified":None,
 "summary":"Collateral-free loans for non-farm micro/small businesses via banks, NBFCs and MFIs. Tiers: Shishu, Kishore, Tarun.",
 "rules":[R("category","eq","entrepreneur","Applicant is an entrepreneur"),R("age","gte",18,"Age 18 or above"),R("loan_amount","lte",1000000,"Loan need up to Rs 10 lakh (standard tiers)")],
 "documents":["Identity proof","Address proof","Business proof / quotation","Passport photos","Bank statements","Caste certificate (if applicable)"]},
{"id":"standup","name":"Stand-Up India","category":"entrepreneur","source":"https://www.standupmitra.in","last_verified":None,
 "summary":"Bank loans of Rs 10 lakh to Rs 1 crore for greenfield enterprises led by SC/ST and/or women entrepreneurs.",
 "rules":[R("category","eq","entrepreneur","Applicant is an entrepreneur"),R("age","gte",18,"Age 18 or above"),R("business_stage","eq","new","First-time / new (greenfield) enterprise"),
  R("loan_amount","between",[1000000,10000000],"Loan need between Rs 10 lakh and Rs 1 crore"),R("social_category_or_gender","in",["SC","ST","Female"],"SC/ST and/or woman applicant")],
 "documents":["Identity proof","Address proof","Caste certificate (SC/ST)","Project report","Business registration / Udyam","Bank statements"]},
{"id":"pmegp","name":"PMEGP (Prime Minister's Employment Generation Programme)","category":"entrepreneur","source":"https://www.kviconline.gov.in/pmegpeportal","last_verified":None,
 "summary":"Credit-linked subsidy for setting up new micro-enterprises. Project-cost ceilings and subsidy rates vary by sector and category; check portal.",
 "rules":[R("category","eq","entrepreneur","Applicant is an entrepreneur"),R("age","gte",18,"Age 18 or above"),R("business_stage","eq","new","New project (existing units generally not eligible)")],
 "documents":["Identity proof","Address proof","Project report","Educational / EDP training certificate","Caste / special category certificate (if applicable)"]},
{"id":"csis","name":"Central Sector Interest Subsidy (CSIS) for education loans","category":"student","source":"https://www.vidyalakshmi.co.in","last_verified":None,
 "summary":"Interest subsidy during moratorium for education loans for students from economically weaker families, for approved courses in India.",
 "rules":[R("category","eq","student","Applicant is a student"),R("admitted","eq",True,"Admission secured"),R("annual_family_income","lte",450000,"Annual family income up to Rs 4.5 lakh")],
 "documents":["Admission letter","Fee structure","Income certificate","Identity & address proof","Mark sheets","Co-borrower (parent) KYC"]},
{"id":"vidyalaxmi","name":"PM-Vidyalaxmi education loan portal","category":"student","source":"https://pmvidyalaxmi.co.in","last_verified":None,
 "summary":"Single portal to apply for education loans from participating banks; terms set by each bank.",
 "rules":[R("category","eq","student","Applicant is a student"),R("admitted","eq",True,"Admission secured")],
 "documents":["Admission letter","Fee structure","Identity & address proof","Mark sheets","Co-borrower KYC"]},
]
# DEMONSTRATION PLACEHOLDERS ONLY. No real partner data is bundled. Add verified partners via POST /api/partners (ADMIN_TOKEN).
PARTNERS=[
{"pid":"sample-belagavi","name":"SAMPLE partner (placeholder, not real)","type":"bank","state":"Karnataka","district":"Belagavi","address":"Sample data","schemes":["mudra","csis"],"sample":True,"status":"sample","verified":False,"services":[],"contact_email":None,"contact_phone":None,"website":None},
{"pid":"sample-pune","name":"SAMPLE partner (placeholder, not real)","type":"nbfc","state":"Maharashtra","district":"Pune","address":"Sample data","schemes":["mudra"],"sample":True,"status":"sample","verified":False,"services":[],"contact_email":None,"contact_phone":None,"website":None},
]
