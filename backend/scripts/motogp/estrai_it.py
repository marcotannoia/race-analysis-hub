"""Seconda fonte: le pagine italiane dei gran premi, compilate in modo indipendente da quelle inglesi."""
import re
from tabelle import griglia, pulisci, tabelle, testo
from estrai import intero, numero, percorso, persona, sezioni, tempo_ms

MESI = {m: i + 1 for i, m in enumerate('gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split())}
REGINA = re.compile(r'moto ?gp|\b500\b', re.I)
ALTRE = re.compile(r'\b(?:50|80|125|250|350)\b|moto ?[23e]\b|sidecar|side-car|thunderbike|superbike|formula|junior|senior|lightweight', re.I)


def tempo_it(s):
    s = s.replace('h', ':').replace("' ", ':').replace("'", ':').replace('"', '.').replace('’', ':').replace('”', '.').replace('″', '.').replace('′', ':')
    s = re.sub(r'\s+', '', s).strip('.:'); s = re.sub(r':+', ':', s); s = re.sub(r'\.+', '.', s).replace('.:', ':')
    return tempo_ms(s)


def pulisci_it(t):
    t = re.sub(r'\{\{\s*bandiera\s*\|\s*([^|{}]*)[^{}]*\}\}', lambda m: '⟦' + m[1].strip() + '⟧', t, flags=re.I).replace('{{!}}', '|')
    return pulisci(t)


def riquadro(t):
    i = t.lower().find('{{gara del motomondiale'); d = {}
    if i < 0: return d
    c = {m[1].strip(): m[2].strip() for m in re.finditer(r'\n\s*\|\s*([A-Za-z_0-9 ]+?)\s*=[ \t]*([^\n]*)', t[i:i + 14000])}
    d['round'] = intero(c.get('Gara_No', '')); d['km'] = numero(c.get('Percorso_km', '')); d['meteo'] = testo(c.get('Tempo_atmosferico', '')) or None; d['ufficiale'] = testo(c.get('Nome ufficiale', '')) or None
    m = re.search(r'(\d{1,2})º?\s+([a-z]+)\s*$', testo(re.sub(r'\d{4}', '', c.get('Data', ''))).lower()); a = intero(c.get('Anno', ''))
    if m and m[2] in MESI and a: d['data'] = f'{a}-{MESI[m[2]]:02d}-{int(m[1]):02d}'
    l = re.search(r'\[\[([^\]|]+)', c.get('Luogo', '')); d['circuito'] = l[1] if l else testo(c.get('Luogo', '')) or None; d['tipo_circuito'] = testo(c.get('Percorso', '')) or None
    n = next((k for k in range(1, 7) if REGINA.search(c.get(f'Classe{k}', '')) and not re.search(r'sprint', c.get(f'Classe{k}', ''), re.I)), None)
    if n:
        d['giri'] = intero(c.get(f'Distanza_giri_{n}', '')); d['distanza'] = numero(c.get(f'Distanza_km_{n}', ''))
        for a, b in (('Pole', 'pole'), ('Fast', 'veloce'), ('Primo', 'primo')):
            v = c.get(f'{a}_Pilota_{n}', '').strip('[]'); d[b] = dict(link=v.split('|')[0].strip(), nome=v.split('|')[-1].strip()) if v else None
        d['pole_tempo'] = tempo_it(testo(c.get(f'Pole_Tempo_{n}', '')).split(' a ')[0]); d['veloce_tempo'] = tempo_it(testo(c.get(f'Fast_Tempo_{n}', '')).split(' a ')[0]); d['veloce_giro'] = intero(c.get(f'Fast_Giro_{n}', ''))
    return d


def _colonne(g):
    n = {}
    for i, c in enumerate(g):
        h = re.sub(r'[^a-zàèéìòù/ ]', '', c.testo.lower()).strip()
        k = {'pos': 'pos', 'posizione': 'pos', 'pilota': 'pilota', 'piloti': 'pilota', 'moto': 'moto', 'motocicletta': 'moto', 'costruttore': 'moto', 'casa': 'moto', 'squadra': 'team', 'team': 'team', 'scuderia': 'team', 'giri': 'giri', 'tempo': 'tempo', 'tempo/distacco': 'tempo', 'distacco': 'tempo', 'tempo/ritiro': 'tempo',
             'griglia': 'griglia', 'punti': 'punti', 'n': 'num', 'nº': 'num', 'numero': 'num', 'motivo ritiro': 'motivo', 'motivo': 'motivo', 'causa': 'motivo', 'passeggero': 'passeggero'}.get(h) or ('num' if c.testo.strip() in ('Nº', 'N°', 'N.', 'No', 'No.') else None)
        if k and k not in n: n[k] = i
    return n


def classifiche(t):
    t = pulisci_it(t); indice = list(sezioni(t)); fuori = {}
    unica = not any(ALTRE.search(x[1][-1]) for x in indice)
    for pos, attr, righe in tabelle(t):
        G = griglia(righe); p = percorso(indice, pos)
        if len(G) < 2: continue
        i = next((i for i, g in enumerate(G[:3]) if 'pilota' in _colonne(g)), None)
        if i is None: continue
        c = _colonne(G[i])
        if 'passeggero' in c or 'moto' not in c: continue
        cl = next((x for x in reversed(p) if REGINA.search(x) or ALTRE.search(x)), None)
        if cl is None and not unica or cl and (ALTRE.search(cl) and not REGINA.search(cl)): continue
        s = ' / '.join(p).lower(); u = p[-1].lower() if p else ''
        if re.search(r'qualific|prove|griglia', s) and 'non qualific' not in s and 'punti' not in c: continue
        tipo = 'sprint' if 'sprint' in s else 'gara'
        esito = 'DNQ' if 'non qualific' in u else 'DNS' if re.search(r'non (partit|part)', u) else 'DSQ' if 'squalific' in u else 'DNF' if 'ritir' in u else 'NC' if 'non classific' in u else 'WD' if 'assent' in u or 'non present' in u else None
        out = fuori.setdefault(tipo, [])
        for g in G[i + 1:]:
            if len(g) <= c['pilota'] or g[c['pilota']].testo.strip().lower() in ('', 'pilota', 'pilot', 'piloti'): continue
            v = lambda k: g[c[k]].testo if k in c and c[k] < len(g) else ''
            x = persona(g[c['pilota']]); x['pos'] = intero(v('pos')) if not esito else None
            e = esito or (None if x['pos'] else {'RIT': 'DNF', 'NP': 'DNS', 'NQ': 'DNQ', 'SQ': 'DSQ', 'SQU': 'DSQ', 'NC': 'NC', 'ES': 'EX'}.get(re.sub('[^A-Z]', '', v('pos').upper()), 'DNF' if re.search('rit', v('tempo'), re.I) else None))
            if not x['pos'] and not e: continue
            m = g[c['moto']] if c['moto'] < len(g) else None; tm = g[c['team']] if 'team' in c and c['team'] < len(g) else None
            x.update(esito=e, num=intero(v('num')), moto=m.testo if m else None, moto_link=m.link[0][0] if m and m.link else None, team=tm.testo if tm else None, giri=intero(v('giri')), tempo=v('tempo') or None, griglia=intero(v('griglia')), punti=numero(v('punti')), motivo=v('motivo') or None)
            out.append(x)
    return {k: v for k, v in fuori.items() if len(v) >= 3}
