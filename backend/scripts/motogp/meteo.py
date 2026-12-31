"""Meteo delle ore di gara (13-16 locali) dalla rianalisi ERA5 tramite Open-Meteo (CC BY 4.0). È una stima sull'area, non una centralina in pista."""
import json, os, time, urllib.error, urllib.parse, urllib.request

AGENTE = {'User-Agent': 'archivio-gp-ricerca/1.0'}


def leggi(gare):
    """Una richiesta sola per più gare: il servizio lascia cadere le connessioni quando sono tante."""
    e = lambda j: ','.join(str(g[j]) for g in gare)
    q = urllib.parse.urlencode(dict(latitude=e(1), longitude=e(2), start_date=e(3), end_date=e(3), hourly='temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m', timezone=','.join(['auto'] * len(gare))), safe=',')
    for t in range(12):
        try:
            with urllib.request.urlopen(urllib.request.Request('https://archive-api.open-meteo.com/v1/archive?' + q, headers=AGENTE), timeout=12) as r: v = json.load(r)
            v = v if isinstance(v, list) else [v]; assert len(v) == len(gare)
            return {g[0]: x for g, x in zip(gare, map(riassumi, v)) if x}
        except urllib.error.HTTPError as x: print('errore', x.code, x.read()[:200], flush=True); time.sleep(65 if x.code == 429 else 5)
        except (OSError, ValueError, AssertionError): time.sleep(1)
    return {}


def riassumi(x):
    h = x['hourly']; v = lambda k: [y for y in h[k][13:17] if y is not None]; m = lambda k: round(sum(v(k)) / len(v(k)), 1) if v(k) else None
    return dict(aria=m('temperature_2m'), umidita=m('relative_humidity_2m'), vento=m('wind_speed_10m'), pioggia=round(sum(v('precipitation')), 1) if v('precipitation') else None) if v('temperature_2m') else None


def raccogli(gare, file):
    """gare: [(chiave, lat, lon, giorno)]; venti per richiesta, riprende da dove si era fermato"""
    fatto = json.load(open(file)) if os.path.exists(file) else {}; mancano = [g for g in gare if g[0] not in fatto]
    for i in range(0, len(mancano), 20):
        fatto.update(leggi(mancano[i:i + 20])); print(len(fatto), 'di', len(gare), flush=True)
        with open(file, 'w') as h: json.dump(fatto, h)
        time.sleep(1)
    return fatto
