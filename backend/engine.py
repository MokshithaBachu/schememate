def _chk(r,p):
    f,o,v=r["field"],r["op"],r["value"]
    if f=="social_category_or_gender":
        x=[i for i in (p.get("social_category"),p.get("gender")) if i]
        if not x: return None
        return True if any(i in v for i in x) else (False if len(x)==2 else None)
    x=p.get(f)
    if x in (None,""): return None
    try:
        if o=="eq": return x==v
        if o=="gte": return float(x)>=v
        if o=="lte": return float(x)<=v
        if o=="between": return v[0]<=float(x)<=v[1]
        if o=="in": return x in v
    except (TypeError,ValueError): return None
def evaluate(s,p):
    res=[]
    for r in s["rules"]:
        c=_chk(r,p); res.append({"rule":r["label"],"field":r["field"],"result":"unknown" if c is None else ("pass" if c else "fail")})
    if any(x["result"]=="fail" for x in res): st="not_eligible"
    elif any(x["result"]=="unknown" for x in res): st="possibly_eligible"
    else: st="eligible"
    return {"id":s["id"],"name":s["name"],"summary":s["summary"],"source":s["source"],"last_verified":s["last_verified"],"status":st,"rules":res,"documents":s["documents"]}
def emi(P,rate,months):
    if P<=0 or months<=0 or rate<0: raise ValueError("principal and months must be positive; rate cannot be negative")
    r=rate/1200
    e=P/months if r==0 else P*r*(1+r)**months/((1+r)**months-1)
    return {"emi":round(e,2),"total_payment":round(e*months,2),"total_interest":round(e*months-P,2)}
