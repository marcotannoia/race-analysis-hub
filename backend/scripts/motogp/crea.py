"""Mette insieme il file dell'archivio MotoGP: risultati (costruisci.py), meteo (meteo.py) e misure delle piste (tracciati.py).
Uso: python3 -I backend/scripts/motogp/crea.py CARTELLA_CACHE [archivio|meteo|tracciati|unisci]   (senza passo li esegue tutti)
La cartella di cache sta fuori dal progetto; ogni raccolta riprende da dove si era fermata. La previsione del primo GP si aggiunge
con node backend/scripts/motogp/preparaPrevisioni.js."""
import gzip, json, os, sys

QUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, QUI)
FILE = os.path.join(QUI, '../../data/motogp/archivio.json.gz')
RECENTI = 2002  # da qui le piste entrano nel confronto: è l'inizio dell'era MotoGP
BAGNATO = 1.045  # con la pista bagnata il giro veloce è molto più lento della pole; sull'asciutto lo stacco tipico è l'1,2%
KM_FUTURI = {'adelaide-street-circuit': 4.13, 'autodromo-oscar-y-juan-galvez': 4.3}


def leggi(f):
    with (gzip.open(f) if f.endswith('.gz') else open(f, 'rb')) as h: return json.loads(h.read())


def scrivi(f, d):
    b = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode()
    with (gzip.GzipFile(f, 'wb', 9, mtime=0) if f.endswith('.gz') else open(f, 'wb')) as h: h.write(b)


def archivio(c):
    import costruisci
    A = costruisci.Archivio(c); A.leggi(); A.presenze()
    for a in range(1949, costruisci.ULTIMO + 1): A.stagione(a)
    scrivi(c + '/archivio.json.gz', A.chiudi())


def meteo(c):
    import meteo as m
    A = leggi(c + '/archivio.json.gz'); C = {x['id']: x for x in A['circuiti']}
    m.raccogli([(g['circuito'] + '|' + g['data'], C[g['circuito']]['lat'], C[g['circuito']]['lon'], g['data']) for s in reversed(A['stagioni']) for g in s['gare'] if not g.get('annullata')], c + '/meteo.json')


def tracciati(c):
    import tracciati as t
    A = leggi(c + '/archivio.json.gz'); C = {x['id']: x for x in A['circuiti']}; km = {}
    for s in A['stagioni']:
        if s['anno'] >= RECENTI:
            for g in s['gare']: km[g['circuito']] = g.get('km') or km.get(g['circuito'])
    for g in A['futuro']['calendario']: km.setdefault(g['circuito'], KM_FUTURI.get(g['circuito']))
    scrivi(c + '/tracciati.json', t.costruisci([dict(id=i, lat=C[i]['lat'], lon=C[i]['lon'], km=k) for i, k in km.items() if k], c))


def doppioni(A):
    """stesso nome e stessa nazione a pochi anni di distanza, una delle due schede senza pagina propria: è la stessa persona"""
    anni, nomi, scambi = {}, {}, {}
    for s in A['stagioni']:
        for g in s['gare']:
            for r in g.get('gara') or []: anni.setdefault(r['p'], set()).add(s['anno'])
    for p in A['piloti']: nomi.setdefault((p['nome'].casefold(), p.get('naz')), []).append(p)
    for v in nomi.values():
        noto = [p for p in v if p.get('pagina')]
        for p in v:
            if len(noto) == 1 and not p.get('pagina') and anni.get(p['id']) and anni.get(noto[0]['id']) and min(abs(a - b) for a in anni[p['id']] for b in anni[noto[0]['id']]) <= 3 and not anni[p['id']] & anni[noto[0]['id']]: scambi[p['id']] = noto[0]['id']
    def cambia(x):
        if isinstance(x, list):
            for y in x: cambia(y)
        elif isinstance(x, dict):
            for k in ('p', 'pilota'):
                if x.get(k) in scambi: x[k] = scambi[x[k]]
            for y in x.values(): cambia(y)
    cambia(A['stagioni']); A['piloti'] = [p for p in A['piloti'] if p['id'] not in scambi]; print('schede unite', scambi)


def unisci(c):
    A = leggi(c + '/archivio.json.gz'); M = leggi(c + '/meteo.json') if os.path.exists(c + '/meteo.json') else {}; T = leggi(c + '/tracciati.json') if os.path.exists(c + '/tracciati.json') else {}
    for s in A['stagioni']:
        for g in s['gare']:
            dichiarata = g.pop('bagnata', None); p, v = (g.get('pole') or {}).get('tempo'), (g.get('veloce') or {}).get('tempo')
            if dichiarata: g['bagnata'] = 'dichiarata'
            elif s['anno'] >= RECENTI and p and v and v / p > BAGNATO: g['bagnata'] = 'dai_tempi'
            m = M.get(g['circuito'] + '|' + g['data'])
            if m and not g.get('annullata'): g['meteo'] = m
            for k in ('pole', 'veloce'):
                if g.get(k): g[k] = {q: x for q, x in g[k].items() if x is not None and q not in ('letture', 'concordi')}
            for k in ('tipo_circuito', 'nome_it'): g.pop(k, None)
    for x in A['circuiti']:
        if x['id'] in T: x['profilo'] = T[x['id']]
    for p in A['piloti']:
        for k in [k for k, v in p.items() if v is None]: del p[k]
    doppioni(A); A.pop('serie', None)
    for s in A['stagioni']:  # la verifica incrociata può spostare una posizione: le righe tornano in ordine
        for g in s['gare']:
            for k in ('gara', 'sprint', 'qualifica'):
                if g.get(k): g[k].sort(key=lambda r: r.get('pos') or 999)
    A['fonti'].update({'openstreetmap': 'ODbL 1.0', 'open-meteo': 'CC BY 4.0'}); scrivi(FILE, A)
    print(len(M), 'giornate con meteo,', len(T), 'piste misurate,', os.path.getsize(FILE), 'byte')


if __name__ == '__main__':
    passi = dict(archivio=archivio, meteo=meteo, tracciati=tracciati, unisci=unisci)
    for k in sys.argv[2:] or passi: passi[k](sys.argv[1].rstrip('/'))
