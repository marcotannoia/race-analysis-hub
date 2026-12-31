"""Dal wikitext alle righe: classifiche delle gare, sprint, qualifiche e tabella mondiale della classe regina (500cc fino al 2001, poi MotoGP)."""
import html, re
from tabelle import griglia, pulisci, tabelle, testo

ANNI = range(1949, 2028)
titolo_stagione = lambda a: f'{a} MotoGP World Championship' if a >= 2012 else f'{a} Grand Prix motorcycle racing season'
CLASSI = re.compile(r'moto ?gp|moto ?[23e]\b|\b(?:50|80|125|250|350|500|750|600) ?cc|sidecar|side-?cars|production|b2[ab]|formula', re.I)
REGINA = re.compile(r'moto ?gp|\b500 ?cc', re.I)
ESITI = {'ret': 'DNF', 'dnf': 'DNF', 'nc': 'NC', 'dnq': 'DNQ', 'dns': 'DNS', 'dsq': 'DSQ', 'dq': 'DSQ', 'wd': 'WD', 'ex': 'EX', 'exc': 'EX', 'c': 'C', 'np': 'DNP', 'tbd': None, 'inj': 'DNS', 'dnp': 'DNP', 'pl': 'DNF', 'otl': 'NC'}


def sezioni(t):
    pila = []
    for m in re.finditer(r'^(=+) *(.*?) *\1 *$', t, re.M):
        l = len(m[1]); pila = [x for x in pila if x[0] < l] + [(l, html.unescape(testo(m[2])))]; yield m.start(), [x[1] for x in pila]


def percorso(indice, pos):
    p = []
    for s, x in indice:
        if s > pos: break
        p = x
    return p


def regina(p):
    """vero se il titolo più interno che nomina una classe nomina la classe regina"""
    for x in reversed(p):
        if CLASSI.search(x): return bool(REGINA.search(x)) and not re.search(r'moto ?[23e]\b|\b(?:125|250|350) ?cc|side-?car|production|formula', x, re.I)
    return None


def tempo_ms(s):
    m = re.fullmatch(r"(?:(\d+)[:h.] ?)?(?:(\d+)[:.'])?(\d{1,2})(?:[.,](\d{1,3}))?", s.strip(' "'))
    if not m or not (m[1] or m[2] or m[4]): return None
    h, mi, se, f = m.groups()
    if mi is None and h is not None: h, mi = None, h
    return ((int(h or 0) * 60 + int(mi or 0)) * 60 + int(se)) * 1000 + int((f or '0').ljust(3, '0'))


def intero(s):
    m = re.match(r'\d+', s.replace(' ', '')); return int(m[0]) if m else None


def numero(s):
    m = re.search(r'\d+(?:[.,]\d+)?', s.replace('½', '.5').replace('⅓', '.333')); return float(m[0].replace(',', '.')) if m else None


def persona(c):
    l = [x for x in c.link if not x[0].startswith((':', 'Category'))]
    nome = re.sub(r'\s*[\[(†‡#*].*$', '', c.testo).strip(' .,*†‡')
    return dict(link=l[0][0] if l else None, nome=nome, naz=c.bandiera)


def _colonne(testata):
    n = {}
    for i, c in enumerate(testata):
        h = c.testo.lower().strip(' .')
        k = {'pos': 'pos', 'position': 'pos', 'place': 'pos', 'no': 'num', 'number': 'num', 'rider': 'pilota', 'biker': 'pilota', 'team': 'team', 'manufacturer': 'moto', 'constructor': 'moto', 'machine': 'moto', 'bike': 'moto', 'motorcycle': 'moto',
             'laps': 'giri', 'time/retired': 'tempo', 'time': 'tempo', 'grid': 'griglia', 'final grid': 'griglia', 'points': 'punti', 'pts': 'punti', 'q1': 'q1', 'q2': 'q2', 'passenger': 'passeggero', 'laptime': 'tempo'}.get(h)
        if k and k not in n: n[k] = i
    return n


def classifiche(t):
    """classifiche della classe regina nella pagina di una gara: {'gara': [...], 'sprint': [...], 'qualifica': [...]}"""
    t = pulisci(t); indice = list(sezioni(t)); fuori = {}
    for pos, attr, righe in tabelle(t):
        G = griglia(righe)
        if len(G) < 4: continue
        p = percorso(indice, pos); tutto = ' / '.join(p).lower()
        if 'standings' in tutto and 'tt' not in tutto.split(): continue
        r = regina(p)
        if r is False: continue
        inizio = next((i for i, g in enumerate(G[:3]) if 'pilota' in _colonne(g)), None)
        if inizio is None: continue
        c = _colonne(G[inizio])
        if len(G) > inizio + 1 and 'q1' in _colonne(G[inizio + 1]): c.update({k: v for k, v in _colonne(G[inizio + 1]).items() if k in ('q1', 'q2')}); inizio += 1
        if 'passeggero' in c: continue
        q = 'q1' in c or 'q2' in c
        if not q and ('punti' not in c or 'practice' in tutto or 'free' in tutto): continue
        tipo = 'qualifica' if q else 'sprint' if any('sprint' in x.lower() for x in p[-2:]) else 'gara'
        if r is None and (tipo in fuori or not q and CLASSI.search(t[:200]) is None and len([x for x in indice if CLASSI.search(x[1][-1])]) > 0): continue
        if tipo in fuori and len(fuori[tipo]) >= 3: continue  # le tabelle successive sono parziali o di altre manche
        out = []; band = lambda k: sum(1 for g in G[inizio + 1:] if len(g) > c[k] and g[c[k]].bandiera)
        if 'team' in c and not band('pilota') and band('team') > 3: c['pilota'], c['team'] = c['team'], c['pilota']  # intestazioni scambiate nella fonte
        for g in G[inizio + 1:]:
            if len(g) <= c['pilota'] or g[c['pilota']] is g[c.get('pos', 0)] and c.get('pos', 0) != c['pilota'] or g[c['pilota']].testa and g[c['pilota']].testo.lower() == 'rider': continue
            v = lambda k: g[c[k]].testo if k in c and c[k] < len(g) else ''
            x = persona(g[c['pilota']])
            if not x['nome'] or re.match(r'fastest|pole|source|sources|note|ot', x['nome'], re.I) and not x['link']: continue
            pt = v('pos').lower().strip(' .'); x['pos'] = intero(pt); x['esito'] = None if x['pos'] else ESITI.get(re.sub(r'[^a-z]', '', pt), pt.upper()[:4] or None)
            m = g[c['moto']] if 'moto' in c and c['moto'] < len(g) else None
            tm = g[c['team']] if 'team' in c and c['team'] < len(g) else None
            x.update(num=intero(v('num')), moto=m.testo if m else None, moto_link=m.link[0][0] if m and m.link else None, team=tm.testo if tm else None, team_link=tm.link[0][0] if tm and tm.link else None)
            if q: x.update(q1=tempo_ms(v('q1')), q2=tempo_ms(v('q2')), griglia=intero(v('griglia')))
            else: x.update(giri=intero(v('giri')), tempo=v('tempo') or None, griglia=intero(v('griglia')), pitlane=bool(re.search(r'pit|pl\b', v('griglia'), re.I)), punti=numero(v('punti')) or 0)
            out.append(x)
        if len(out) >= 3: fuori[tipo] = out
    return fuori


def _cella(c, anno):
    """(posizione, esito, pole, giro veloce, posizione sprint) di una casella della tabella mondiale"""
    r = re.sub(r'<br\s*/?>', ' ', c.raw); apici = ' '.join(re.findall(r'<sup>(.*?)</sup>', r, re.S)); base = re.sub(r'<sup>.*?</sup>', '', r, flags=re.S)
    b = testo(base).strip(' .*†‡'); sup = testo(apici); pos = intero(b)
    esito = None if pos else ESITI.get(re.sub(r'[^a-z]', '', b.lower()), b.upper()[:4] or None) if b else None
    if anno >= 2023:
        n = re.search(r'\d+', sup); return pos, esito, 'P' in sup, 'F' in sup, int(n[0]) if n else None
    g = "'''" in base; i = bool(re.search(r"(?<!')''(?!')|'''''", base))
    return pos, esito, g, i, None


def mondiale(t, anno):
    """tabella mondiale piloti: gare in ordine e, per ogni pilota, posizione finale, punti e casella di ogni gara"""
    t = pulisci(t); indice = list(sezioni(t)); scelte = []
    for pos, attr, righe in tabelle(t):
        G = griglia(righe)
        if len(G) < 8 or len(G[0]) < 8: continue
        h = [c.testo.lower().strip(' .') for c in G[0]]
        if 'rider' not in h[:3] or h[0] not in ('pos', 'place', 'position'): continue
        p = percorso(indice, pos)
        if regina(p) is False: continue
        scelte.append((G, h, p))
    if not scelte: raise ValueError(f'{anno}: tabella mondiale assente')
    G, h, p = scelte[0]
    fisse = {'pos': 0, 'pilota': h.index('rider')}
    for k, nomi in (('moto', ('bike', 'machine', 'constructor', 'manufacturer')), ('team', ('team',)), ('punti', ('pts', 'points'))):
        fisse[k] = next((h.index(n) for n in nomi if n in h), None)
    gare = [(i, G[0][i].link[0][0] if G[0][i].link else None, G[0][i].testo, G[0][i].bandiera, G[0][i].colore) for i in range(2, len(h)) if i not in fisse.values() and re.fullmatch(r'[A-Z][A-Za-z0-9]{1,3}\.?\d?', G[0][i].testo)]
    piloti = []; prima = None
    for g in G[1:]:
        if len(g) < len(h) - 1 or g[fisse['pilota']].testo.lower() in ('rider', 'pilot') or not g[fisse['pilota']].testo or re.match(r'(sources?|notes?)\b', g[fisse['pilota']].testo, re.I): continue
        x = persona(g[fisse['pilota']]); val = lambda k: g[fisse[k]] if fisse[k] is not None and fisse[k] < len(g) else None
        moto, team = val('moto'), val('team')
        caselle = {j: (_cella(g[i], anno) if i < len(g) else (None,) * 5) + (g[i] if i < len(g) else None,) for j, (i, *_) in enumerate(gare)}
        riga = dict(**x, moto=moto.testo if moto else None, moto_link=moto.link[0][0] if moto and moto.link else None, team=team.testo if team else None, team_link=team.link[0][0] if team and team.link else None)
        if prima and g[fisse['pilota']] is prima['cella']:  # stesso pilota su due moto o squadre
            for j, v in caselle.items():
                gia = prima['caselle'][j]
                if v[5] is gia[5]: continue
                if v[0] or v[1]: prima['caselle'][j] = v; prima['mezzi'][j] = riga
            continue
        pt = val('punti').testo if val('punti') else ''
        lordi = re.search(r'\((\d+(?:[.,]\d+)?)\)', pt)
        prima = dict(cella=g[fisse['pilota']], pos=intero(g[0].testo), punti=numero(pt), lordi=float(lordi[1].replace(',', '.')) if lordi else None, caselle=caselle, mezzi={}, **riga); piloti.append(prima)
    for x in piloti: x.pop('cella'); x['caselle'] = {j: v[:5] for j, v in x['caselle'].items()}
    return dict(anno=anno, gare=[dict(link=l, sigla=s, naz=n, bagnata=col in ('add8e6', 'ddf', 'aaccff', 'lightblue', 'ccccff', 'cedff2') if col else False, colore=col) for _, l, s, n, col in gare], piloti=piloti)


MESI = {m: i + 1 for i, m in enumerate('january february march april may june july august september october november december'.split())}


def data_iso(s, anno):
    """l'ultimo giorno indicato è quello della gara ("12–13 April" -> 13 aprile)"""
    s = re.sub(r'(\d)(st|nd|rd|th)\b', r'\1', s.replace('{{nowrap|', ''))
    m = re.findall(r'(\d{1,2})\s+([A-Z][a-z]+)', s); m = [(g, x) for g, x in m if x.lower() in MESI]
    if not m: m = [(g, x) for x, g in re.findall(r'([A-Z][a-z]+)\s+(\d{1,2})\b', s) if x.lower() in MESI]
    return f'{anno}-{MESI[m[-1][1].lower()]:02d}-{int(m[-1][0]):02d}' if m else None


def calendario(t, anno):
    """prove della stagione: round, data, nome ufficiale, nome comune, circuito, vincitore della classe regina, pagina della gara"""
    t = pulisci(t); per = {}
    for pos, attr, righe in tabelle(t):
        G = griglia(righe)
        if len(G) < 4: continue
        h = [c.testo.lower().strip(' .') for c in G[0]]
        if h[0] not in ('round', 'rnd', 'no') or 'date' not in h or not ({'grand prix', 'race'} & set(h)): continue
        ip = next(i for i, x in enumerate(h) if x in ('grand prix', 'race')); ic = next(i for i, x in enumerate(h) if x in ('circuit', 'location'))
        iv = next((i for i, x in enumerate(h) if re.fullmatch(r'(500 ?cc|motogp) winner', x)), None); ir = h.index('report') if 'report' in h else None
        for g in G[1:]:
            n = intero(g[0].testo)
            if not n or len(g) <= ic: continue
            r = per.setdefault(n, {'round': n}); c = g[ic]; v = g[iv] if iv is not None and iv < len(g) else None
            d = data_iso(g[1].testo, anno)
            if r.get('data') and d and r['data'] != d: r['data_altra'] = d
            r.setdefault('data', d); r.setdefault('ufficiale', re.sub(r'[\[\]]|\|.*$', '', g[ip].testo).strip(' †‡*')); r['nome'] = re.sub(r'[\[\]]', '', g[ip].testo).strip(' †‡*'); r['serie'] = g[ip].link[0][0] if g[ip].link else r.get('serie')
            if c.link and not r.get('circuito'): r['circuito'] = c.link[0][0]
            r.setdefault('luogo', c.testo.strip(' †‡*')); r['bandiera'] = r.get('bandiera') or g[ip].bandiera
            if v is not None: r['vincitore'] = persona(v) if v.link else None; r['con_vincitori'] = True
            if ir is not None and ir < len(g) and g[ir].link: r['pagina'] = g[ir].link[0][0]
    return [per[n] for n in sorted(per)]


def giri_gare(s, totale):
    """"1–3, 5–6, 8" -> [1,2,3,5,6,8]; "All" -> tutte"""
    if re.match(r'all', s.strip(), re.I): return list(range(1, totale + 1))
    o = set()
    for a, b in re.findall(r'(\d+)(?:\s*[–—-]\s*(\d+))?', s):
        if int(b or a) <= 40: o.update(range(int(a), int(b or a) + 1))
    return sorted(o)


def iscritti(t, anno, totale):
    t = pulisci(t); indice = list(sezioni(t)); out = []
    for pos, attr, righe in tabelle(t):
        G = griglia(righe)
        i = next((i for i, g in enumerate(G[:3]) if {'team', 'rider'} <= {c.testo.lower() for c in g}), None)
        if i is None or len(G) < 8: continue
        h = [c.testo.lower().strip(' .') for c in G[i]]
        if 'constructor' not in h or 'pos' in h or 'place' in h or regina(percorso(indice, pos)) is False: continue
        k = {n: h.index(n) for n in ('team', 'constructor', 'motorcycle', 'rider', 'rounds', 'tyres', 'tyre', 'tyre supplier') if n in h}; ino = next((j for j, x in enumerate(h) if x.startswith('no') or 'no.' in x), None)
        for g in G[i + 1:]:
            if len(g) <= k['rider'] or g[0] is g[k['rider']] or g[k['rider']].testo.lower() == 'rider' or not g[k['rider']].testo: continue
            x = persona(g[k['rider']]); v = lambda n: g[k[n]] if n in k and k[n] < len(g) else None; tm, co, mo, ro = v('team'), v('constructor'), v('motorcycle'), v('rounds'); go = v('tyres') or v('tyre')
            x.update(team=tm.testo, team_link=tm.link[0][0] if tm.link else None, moto=co.testo, moto_link=co.link[0][0] if co.link else None, modello=mo.testo if mo else None, num=intero(g[ino].testo) if ino is not None else None,
                     gare=giri_gare(ro.testo, totale) if ro else None, gomme=(re.sub(r'\s*\W*$', '', go.testo) or None) if go else None, colore=g[k['rider']].colore)
            pezzi = [testo(z) for z in re.split(r'<br\s*/?>', tm.raw, flags=re.I) if testo(z)]
            if len(pezzi) > 1:
                n = sum(1 for y in out if y['_cella'] is tm); tutti = {id(z[k['rider']]) for z in G[i + 1:] if len(z) > k['team'] and z[k['team']] is tm}
                if len(tutti) == len(pezzi): x['team'] = pezzi[n]
            x['_cella'] = tm; out.append(x)
        break
    for x in out: x.pop('_cella', None)
    return out


def altra_classifica(t, anno, chi):
    """classifica costruttori o squadre: posizione, nome, punti"""
    t = pulisci(t); indice = list(sezioni(t)); nomi = ('constructor', 'manufacturer') if chi == 'costruttori' else ('team',)
    for pos, attr, righe in tabelle(t):
        G = griglia(righe)
        if len(G) < 4 or len(G[0]) < 3: continue
        h = [c.testo.lower().strip(' .') for c in G[0]]
        if h[0] not in ('pos', 'position', 'place') or h[1] not in nomi or regina(percorso(indice, pos)) is False: continue
        ip = next((i for i in range(len(h) - 1, 0, -1) if h[i] in ('pts', 'points')), None)
        if ip is None: continue
        out = []; visti = set(); ult = None
        for g in G[1:]:
            if len(g) < 3 or id(g[1]) in visti or not g[1].testo or g[1].testo.lower() in nomi or re.match(r'(sources?|notes?)\b', g[1].testo, re.I): continue
            visti.add(id(g[1])); p = intero(g[0].testo) or ult; ult = p; n = next((c for c in reversed(g) if re.search(r'\d', c.testo)), None) if len(g) <= ip else g[ip]
            pt = n.testo if n else ''; lordi = re.search(r'\((\d+(?:\.\d+)?)\)', pt)
            out.append(dict(pos=p, nome=re.sub(r'\s*[†‡*]+$', '', g[1].testo), link=g[1].link[0][0] if g[1].link else None, naz=g[1].bandiera, punti=numero(re.sub(r'\(.*?\)', '', pt)), lordi=float(lordi[1]) if lordi else None))
        if out: return out
    return []


def scheda(t):
    """dati del riquadro della pagina gara: lunghezza, pole, giro veloce e podio della classe regina"""
    t = pulisci(t); i = t.find('{{Infobox'); d = {}
    if i < 0: return d
    corpo = t[i:]; campi = {}
    for m in re.finditer(r'\n\s*\|\s*\|?\s*([A-Za-z_ ]+?(?:_[0-9A-Za-z]+)*)\s*=[ \t]*([^\n]*)', corpo[:12000]): campi.setdefault(m[1].strip().replace(' ', '_'), m[2].strip())
    d['km'] = numero(campi.get('Course_km', '')); d['round_stagione'] = intero(campi.get('Race_No', '')); d['data'] = campi.get('Date'); d['luogo'] = campi.get('Location'); d['ufficiale'] = testo(campi.get('Official_Name', '')) or None
    for k in ('MotoGP', '500'):
        if any(campi.get(f'{x}_Rider_{k}') for x in ('First', 'Pole', 'Fast')):
            for a, b in (('Pole', 'pole'), ('Fast', 'veloce'), ('First', 'primo'), ('Second', 'secondo'), ('Third', 'terzo')):
                v = campi.get(f'{a}_Rider_{k}', ''); l = re.search(r'\[\[([^\]|]+)(?:\|([^\]]*))?\]\]', v)
                if testo(v): d[b] = dict(link=l[1].strip() if l else None, nome=testo(v))
            d['pole_tempo'] = tempo_ms(testo(campi.get(f'Pole_Time_{k}', '')).split(' ')[0]); d['veloce_tempo'] = tempo_ms(testo(campi.get(f'Fast_Time_{k}', '')).split(' ')[0]); g = re.search(r'lap (\d+)', campi.get(f'Fast_Time_{k}', ''), re.I); d['veloce_giro'] = int(g[1]) if g else None
            break
    return d
