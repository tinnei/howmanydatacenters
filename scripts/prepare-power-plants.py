import csv, io, json, math, urllib.request
from pathlib import Path
URL="https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv"
def main():
    groups={}
    seen=set()
    with urllib.request.urlopen(URL,timeout=90) as response:
        for row in csv.DictReader(io.TextIOWrapper(response,encoding="utf-8-sig")):
            iso=row["country"]
            ident=row["gppd_idnr"]
            if len(iso)!=3 or not iso.isalpha() or not ident or ident in seen: continue
            try:
                lat,lon,mw=map(float,(row["latitude"],row["longitude"],row["capacity_mw"]))
            except (ValueError,TypeError): continue
            if not all(map(math.isfinite,(lat,lon,mw))) or abs(lat)>90 or abs(lon)>180 or mw<=0: continue
            seen.add(ident)
            groups.setdefault(iso,[]).append(dict(name=row["name"],lat=lat,lon=lon,mw=mw,fuel=row["primary_fuel"],year=row.get("year_of_capacity_data",""),id=ident))
    if not groups: raise ValueError("No valid plant records")
    target=Path("data/power-plants");target.mkdir(parents=True,exist_ok=True)
    for iso,plants in groups.items():
        (target/(iso+".json")).write_text(json.dumps(dict(source=URL,plants=plants),separators=(",",":")),encoding="utf-8")
    print(f"Prepared {len(seen)} historical plant records across {len(groups)} countries")
if __name__=="__main__": main()
