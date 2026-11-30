"""Fletter udtalelser fra /tmp/medier/<kode>.json ind i site/data/medier.json og tjekker felterne.

Brug: python3 scripts/flet_medier.py [mappe]
Hver fil er en liste af udtalelser for én kommune (filnavn = kommunekode).
"""
import json, re, sys, pathlib

MAPPE = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/medier')
MAAL = pathlib.Path(__file__).resolve().parent.parent / 'site' / 'data' / 'medier.json'
KRAV = ['dato', 'navn', 'rolle', 'type', 'vaegt', 'emne', 'resume', 'medie', 'url']
TYPER = {'politiker', 'erhverv', 'organisation'}

def tjek(kode, u):
    fejl = [f for f in KRAV if not u.get(f)]
    if not re.fullmatch(r'20\d\d-\d\d-\d\d', str(u.get('dato', ''))): fejl.append('dato-format')
    if u.get('type') not in TYPER: fejl.append('type')
    if u.get('vaegt') not in (1, 2, 3): fejl.append('vaegt')
    if not str(u.get('url', '')).startswith('https://'): fejl.append('url')
    return fejl

d = json.loads(MAAL.read_text())
for f in sorted(MAPPE.glob('*.json')):
    kode = f.stem
    try:
        liste = json.loads(f.read_text())
    except Exception as e:
        print(kode, 'kan ikke læses:', e); continue
    gode = []
    for u in liste:
        fejl = tjek(kode, u)
        if fejl: print(kode, 'springer over', u.get('emne', '?')[:40], fejl)
        else:
            gode.append({k: v for k, v in u.items() if k in KRAV + ['datoCa', 'parti', 'citat']})
    if gode:
        d['kommuner'][kode] = sorted(gode, key=lambda u: u['dato'], reverse=True)
d['note'] = 'Udtalelserne er fundet ved søgning i danske medier og pressemeddelelser og er sammenfattet i egne ord. Citaterne er gengivet fra kilden; tjek altid originalen via linket.'
MAAL.write_text(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print('kommuner i alt:', len(d['kommuner']), 'udtalelser:', sum(len(v) for v in d['kommuner'].values()))
