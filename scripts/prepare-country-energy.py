import csv, io, json, urllib.request
from pathlib import Path
URL = "https://owid-public.owid.io/data/energy/owid-energy-data.csv"
def number(value):
    try:
        import math
        n = float(value)
        return n if math.isfinite(n) else None
    except (TypeError, ValueError):
        return None
def main():
    with urllib.request.urlopen(URL, timeout=90) as response:
        rows = csv.DictReader(io.TextIOWrapper(response, encoding="utf-8-sig"))
        required = {"country","iso_code","year","electricity_generation","electricity_demand","net_elec_imports"}
        if not required.issubset(rows.fieldnames or []):
            raise ValueError("Unexpected source schema")
        latest = {}
        for row in rows:
            iso = row["iso_code"]
            if len(iso)!=3 or not iso.isalpha(): continue
            generation, demand, imports = (number(row[k]) for k in ("electricity_generation","electricity_demand","net_elec_imports"))
            if generation is None or demand is None or min(generation,demand)<0: continue
            year = int(row["year"])
            if iso not in latest or year > latest[iso]["year"]:
                latest[iso] = dict(country=row["country"],iso=iso,year=year,generation=generation,demand=demand,imports=imports)
    if not latest: raise ValueError("No comparable records")
    target = Path("data/country-energy.json")
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(dict(source=URL,unit="TWh",countries=sorted(latest.values(),key=lambda x:x["country"])),separators=(",",":")),encoding="utf-8")
    print(f"Prepared {len(latest)} country records")
if __name__ == "__main__": main()
