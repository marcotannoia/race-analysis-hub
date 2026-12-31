"""Misure dei tracciati dalla geometria di OpenStreetMap (ODbL 1.0) e quote/temperature da Open-Meteo (CC BY 4.0).

Il giro si ricostruisce unendo i tratti di pista finché la lunghezza coincide con quella ufficiale del Gran Premio.
Le velocità nascono da un modello uguale per tutte le piste: servono a confrontarle, non sono tempi misurati.
"""
import hashlib, json, math, os, sys, time, urllib.parse, urllib.request

AGENTE = {'User-Agent': 'archivio-gp-ricerca/1.0'}
TOLLERANZA = 0.02


def overpass(lat, lon, cartella, raggio=3500):
    f = os.path.join(cartella, f'osm2-{lat:.4f}-{lon:.4f}-{raggio}.json')
    if os.path.exists(f): return json.load(open(f))
    q = f'[out:json][timeout:60];(way["highway"="raceway"](around:{raggio},{lat},{lon});relation["type"="circuit"](around:{raggio},{lat},{lon}););out geom;'
    for t in range(4):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': q}).encode(), headers=AGENTE), timeout=90)); break
        except OSError: time.sleep(20 * (t + 1))
    else: return None
    json.dump(d, open(f, 'w')); time.sleep(8); return d


def metri(a, b):
    k = math.cos(math.radians((a[0] + b[0]) / 2)); return 6371008.8 * math.radians(math.hypot(b[0] - a[0], (b[1] - a[1]) * k))


def archi(d):
    """tratti tra due incroci: (nodo, nodo, punti, lunghezza, percorribile nei due sensi, in circuito)"""
    membri = {}
    for e in d['elements']:
        if e['type'] == 'relation':
            for m in e.get('members', []):
                if m['type'] == 'way': membri.setdefault(m['ref'], set()).add(e['id'])
    vie = []; visti = set(); T = lambda g: (round(g['lat'], 7), round(g['lon'], 7))
    for e in d['elements']:
        fonti = [(e['id'], e.get('tags', {}), e.get('geometry', []))] if e['type'] == 'way' else [(m['ref'], {'oneway': None}, m.get('geometry') or []) for m in e.get('members', []) if m['type'] == 'way']
        for i, tag, g in fonti:
            if i in visti and e['type'] == 'relation' or len(g) < 2: continue
            if re_no(tag): continue
            visti.add(i); vie.append((i, [T(x) for x in g if x], tag))
    uso = {}
    for i, p, _ in vie:
        for j, n in enumerate(p): uso[n] = uso.get(n, 0) + (2 if j in (0, len(p) - 1) else 1)
    A = []
    for i, p, tag in vie:
        a = 0
        for j in range(1, len(p)):
            if j == len(p) - 1 or uso[p[j]] > 1:
                pt = p[a:j + 1]; A.append((pt[0], pt[-1], pt, sum(metri(x, y) for x, y in zip(pt, pt[1:])), tag.get('oneway') not in ('yes', '1', 'true'), len(membri.get(i, ())))); a = j
    return A


def re_no(tag):
    n = (tag.get('name', '') + ' ' + tag.get('sport', '') + ' ' + tag.get('service', '') + ' ' + tag.get('raceway', '')).lower()
    return any(x in n for x in ('kart', 'pit', 'drag', 'motocross', 'horse', 'rc_car', 'speedway', 'box', 'supermoto', 'flat track', 'cycling')) or tag.get('abandoned') == 'yes'


def giro(A, atteso, limite=400000):
    """ciclo semplice con lunghezza più vicina a quella ufficiale"""
    G = {}
    for k, (a, b, p, l, due, r) in enumerate(A):
        G.setdefault(a, []).append((b, k, False)); due and G.setdefault(b, []).append((a, k, True))
    mx = atteso * (1 + TOLLERANZA); migliore = (9e9, None); passi = 0
    # si parte dai tratti più lunghi appartenenti al circuito
    avvii = sorted(range(len(A)), key=lambda k: (-min(A[k][5], 1), -A[k][3]))[:4]
    for k0 in avvii:
        a, b, p, l, due, r = A[k0]; pila = [(b, l, (( k0, False),), frozenset([a, b]), 0)]; passi = 0
        while pila and passi < limite:
            n, tot, via, visti, fuori = pila.pop(); passi += 1
            if n == a:
                e = abs(tot - atteso) / atteso
                if e <= TOLLERANZA and e + fuori / atteso < migliore[0]: migliore = (e + fuori / atteso, via, tot)
                continue
            vic = sorted(G.get(n, []), key=lambda x: (-A[x[1]][5], x[1]), reverse=True)
            for m, k, inv in vic:
                t = tot + A[k][3]
                if t > mx or m in visti and m != a or any(k == z[0] for z in via[-1:]): continue
                if t + metri(m, a) > mx: continue
                pila.append((m, t, via + ((k, inv),), visti | {m}, fuori + (0 if A[k][5] else A[k][3])))
        if migliore[1] and migliore[0] < .01: break
    if not migliore[1]: return None
    pt = []
    for k, inv in migliore[1]:
        q = A[k][2][::-1] if inv else A[k][2]; pt += q if not pt else q[1:]
    return pt, migliore[2]


def ricampiona(pt, ufficiale, passo=5):
    """punti ogni 5 m sul giro chiuso, riportato alla lunghezza ufficiale e lisciato"""
    la0 = pt[0][0]; k = math.cos(math.radians(la0)); R = 6371008.8; xy = [(R * math.radians(b - pt[0][1]) * k, R * math.radians(a - la0)) for a, b in pt]
    if xy[0] != xy[-1]: xy.append(xy[0])
    tot = sum(math.dist(a, b) for a, b in zip(xy, xy[1:])); s = ufficiale / tot; xy = [(x * s, y * s) for x, y in xy]; n = round(ufficiale / passo); out = []; i = 0; acc = 0
    for j in range(n):
        d = j * ufficiale / n
        while acc + math.dist(xy[i], xy[i + 1]) < d: acc += math.dist(xy[i], xy[i + 1]); i += 1
        l = math.dist(xy[i], xy[i + 1]) or 1; f = (d - acc) / l; out.append((xy[i][0] + (xy[i + 1][0] - xy[i][0]) * f, xy[i][1] + (xy[i + 1][1] - xy[i][1]) * f))
    return out


def curvatura(P, ds, sigma):
    """variazione della direzione lungo il giro, lisciata: i vertici della mappa non devono sembrare curve"""
    n = len(P); dire = [math.atan2(P[(i + 1) % n][1] - P[i][1], P[(i + 1) % n][0] - P[i][0]) for i in range(n)]
    d = [math.remainder(dire[i] - dire[i - 1], 2 * math.pi) for i in range(n)]; m = round(3 * sigma / ds); pesi = [math.exp(-.5 * (j * ds / sigma) ** 2) for j in range(-m, m + 1)]; t = sum(pesi) * ds
    return [sum(w * d[(i + j - m) % n] for j, w in enumerate(pesi)) / t for i in range(n)]


def traiettoria(curv, ds, largo=9):
    """raggio della linea ideale: chi piega allarga in ingresso e in uscita, quindi una deviazione lieve è quasi un dritto"""
    n = len(curv); out = list(curv); lim = 1 / 1500; inizio = next((i for i in range(n) if abs(curv[i]) < lim), 0); i = 0
    while i < n:
        j = (inizio + i) % n
        if abs(curv[j]) < lim: i += 1; continue
        seg = []; segno = curv[j] > 0
        while i < n and abs(curv[(inizio + i) % n]) >= lim and (curv[(inizio + i) % n] > 0) == segno: seg.append((inizio + i) % n); i += 1
        meta = min(math.pi / 2, sum(abs(curv[x]) for x in seg) * ds / 2); r = 1 / max(abs(curv[x]) for x in seg); q = r / (r + largo * math.cos(meta) / max(1e-6, 1 - math.cos(meta)))
        for x in seg: out[x] = curv[x] * q
    return out


SIGMA, PIEGA = 14, 1.4


def misure(P, km, sigma=SIGMA, piega=PIEGA):
    """curvatura, curve e un giro simulato con gli stessi limiti per tutte le piste"""
    n = len(P); ds = km * 1000 / n; curv = traiettoria(curvatura(P, ds, sigma), ds)
    # moto di riferimento: circa 950 W/kg con il pilota, resistenza da 350 km/h, 1,1 g in frenata, 0,9 g in trazione
    g = 9.81; vmax = 100; v = [min(vmax, math.sqrt(piega * g / max(abs(k), 1e-5))) for k in curv]; potenza, resistenza = 950, .00095
    for _ in range(2):
        for i in range(2 * n):
            a, b = (i - 1) % n, i % n; u = v[a]; acc = min(.9 * g, potenza / max(u, 10)) - resistenza * u * u; v[b] = min(v[b], math.sqrt(max(1, u * u + 2 * acc * ds)))
        for i in range(2 * n - 1, -1, -1):
            a, b = (i + 1) % n, i % n; v[b] = min(v[b], math.sqrt(v[a] ** 2 + 2 * (1.1 * g + resistenza * v[a] ** 2) * ds))
    tempo = sum(ds / x for x in v)
    # curve: tratti con raggio sotto 350 m e almeno 15° di svolta
    dritto = [abs(k) < 1 / 350 for k in curv]; inizio = next((i for i in range(n) if dritto[i] and not dritto[(i + 1) % n]), 0); curve = []; i = 0
    while i < n:
        j = (inizio + 1 + i) % n
        if dritto[j]: i += 1; continue
        seg = []; segno = curv[j] > 0
        while i < n and not dritto[(inizio + 1 + i) % n] and (curv[(inizio + 1 + i) % n] > 0) == segno: seg.append((inizio + 1 + i) % n); i += 1
        ang = math.degrees(sum(abs(curv[x]) for x in seg) * ds)
        if ang >= 15: curve.append(dict(sinistra=segno, angolo=ang, vmin=min(v[x] for x in seg) * 3.6, inizio=seg[0]))
    ret = []; i = 0
    while i < n:
        j = (inizio + 1 + i) % n
        if abs(curv[j]) >= 1 / 700: i += 1; continue
        l = 0
        while i < n and abs(curv[(inizio + 1 + i) % n]) < 1 / 700: l += ds; i += 1
        if l >= 150: ret.append(l)
    fren = []; i = 0
    while i < n:
        a = (inizio + i) % n; b = (a + 1) % n
        if v[b] < v[a] - .05:
            v0 = v[a]
            while i < n and v[(inizio + i + 1) % n] < v[(inizio + i) % n] - .02: i += 1
            fren.append((v0 * 3.6, v[(inizio + i) % n] * 3.6))
        i += 1
    cambi = sum(1 for a, b in zip(curve, curve[1:] + curve[:1]) if a['sinistra'] != b['sinistra']); R = lambda x, k=1: round(x, k); orario = sum(curv) < 0
    return dict(rettilineoM=round(max(ret, default=0)), rettilineiPercentuale=R(100 * sum(ret) / (km * 1000)), velocitaMassimaStimataKmh=round(max(v) * 3.6), velocitaMediaStimataKmh=R(km * 3600 / tempo), curveLente=sum(c['vmin'] < 110 for c in curve), curveMedie=sum(110 <= c['vmin'] < 170 for c in curve), curveVeloci=sum(c['vmin'] >= 170 for c in curve),
                curve=len(curve), curveDestra=sum(not c['sinistra'] for c in curve), curveSinistra=sum(c['sinistra'] for c in curve), svoltaDestraPercentuale=round(100 * sum(c['angolo'] for c in curve if not c['sinistra']) / max(1, sum(c['angolo'] for c in curve))), frenateForti=sum(a - b > 90 for a, b in fren), energiaFrenataKjKgKm=R(sum((a / 3.6) ** 2 - (b / 3.6) ** 2 for a, b in fren if a - b > 15) / 2000 / km, 2), velocitaMinimaStimataKmh=round(min(v) * 3.6), cambiDirezionePerKm=R(cambi / km, 2), senso='orario' if orario else 'antiorario')


# Verso di marcia dove la mappa non lo indica o potrebbe essere percorsa al contrario.
VERSO = {**{k: 'antiorario' for k in ('sachsenring', 'circuit-of-the-americas', 'phillip-island-grand-prix-circuit', 'circuit-ricardo-tormo', 'motorland-aragon', 'laguna-seca', 'istanbul-park', 'autodromo-internacional-nelson-piquet', 'balaton-park-circuit')},
         **{k: 'orario' for k in ('mugello-circuit', 'tt-circuit-assen', 'circuito-de-jerez', 'circuit-de-la-sarthe', 'circuit-de-barcelona-catalunya', 'donington-park', 'brno-circuit', 'circuito-do-estoril', 'motegi-circuit', 'sepang-international-circuit', 'lusail-international-circuit', 'shanghai-international-circuit', 'misano-world-circuit',
                                 'silverstone-circuit', 'autodromo-termas-de-rio-hondo', 'red-bull-ring', 'buriram-international-circuit', 'algarve-international-circuit', 'mandalika-international-street-circuit', 'buddh-international-circuit', 'autodromo-internacional-ayrton-senna')}}


def costruisci(circuiti, cartella, stampa=print):
    out = {}
    for c in circuiti:
        esito = None
        for raggio in (3000, 5500):
            d = overpass(c['lat'], c['lon'], cartella, raggio)
            if not d: continue
            A = archi(d); esito = giro(A, c['km'] * 1000)
            if esito: break
        if not esito: stampa(c['id'], c['km'], 'giro non ricostruito', len(A) if d else 'nessuna risposta'); continue
        pt, tot = esito; m = misure(ricampiona(pt, c['km'] * 1000), c['km'])
        if VERSO.get(c['id'], m['senso']) != m['senso']: m = misure(ricampiona(pt[::-1], c['km'] * 1000), c['km'])
        m['lunghezzaMappaKm'] = round(tot / 1000, 3); m['datiMappa'] = (d.get('osm3s') or {}).get('timestamp_osm_base', '')[:10]; out[c['id']] = m
        stampa(c['id'], c['km'], round(tot / 1000, 3), json.dumps({k: v for k, v in m.items() if k not in ('datiMappa', 'lunghezzaMappaKm')}))
    return out
