"""Aggiunge all'archivio i dati di dettaglio delle stagioni recenti: qualifiche mancanti, prove libere, warm-up, giro veloce e giri delle sprint, curve ufficiali.
Uso: python3 -I backend/scripts/motogp/completa.py CARTELLA_CACHE     dopo crea.py e prima di preparaPrevisioni.js.
Ogni tempo viene da una tabella pubblicata; dove la tabella manca il dato resta assente. Le correzioni verificate a mano stanno in data/motogp/correzioni.json."""
import json, os, re, sys

QUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, QUI)
import fonti
from crea import FILE, leggi, scrivi
from estrai import intero, percorso, sezioni, tempo_ms
from estrai_it import REGINA, pulisci_it, tempo_it
from tabelle import griglia, pulisci, tabelle, testo
from unisci import norma, somiglia

DAL = 2023  # primo anno con le sprint e con il formato attuale delle prove
SESSIONI = {'FP1': 'fp1', 'P1': 'fp1', 'P2': 'pr', 'PR': 'pr', 'FP': 'fp2', 'FP2': 'fp2', 'FP3': 'fp3', 'SQ': 'sq', 'SPQ': 'sq', 'WUP': 'warmup'}  # sigle dei documenti di gara citati nelle testate
SENZA_NOTE = re.compile(r'<ref.*?(?:</ref>|/>)', re.S)


class Nomi:
    """riconosce i piloti di una stagione dal nome scritto in tabella"""
    def __init__(s, A, stagione):
        chi = {r['p'] for g in stagione['gare'] for k in ('gara', 'sprint', 'qualifica') for r in g.get(k) or []} | {x['p'] for x in stagione['iscritti']}
        s.nomi = {p['id']: norma(p['nome']) for p in A['piloti'] if p['id'] in chi}

    def trova(s, cella):
        l = [x for x in cella.link if ':' not in x[0]]; n = norma(l[0][1] if l else cella.testo)
        if not n: return None
        v = sorted(((somiglia(n, x), i) for i, x in s.nomi.items()), reverse=True)
        return v[0][1] if v and v[0][0] >= 0.86 and (len(v) == 1 or v[1][0] < v[0][0]) else None


def _pilota(testata): return next((j for j, c in enumerate(testata) if re.sub(r'[^a-z]', '', testo(SENZA_NOTE.sub('', c.raw)).lower()) in ('biker', 'rider', 'pilota')), None)


def prove(t, nomi):
    """{'fp1'|'pr'|'fp2'|'warmup': {pilota: millesimi}} dalla pagina inglese; la sessione è quella del documento citato nella testata"""
    t = pulisci(t); indice = list(sezioni(t)); fuori = {}
    for pos, _, righe in tabelle(t):
        s = ' / '.join(percorso(indice, pos)).lower()
        if not re.search('practice|warm', s) or re.search(r'moto ?[23]\b|moto ?e\b', s): continue
        G = griglia(righe); i = next((i for i, g in enumerate(G[:4]) if _pilota(g) is not None), None)
        if i is None: continue
        j, colonne, inizio = _pilota(G[i]), {}, i
        for k in range(i, min(i + 3, len(G))):
            if k > i and _pilota(G[k]) is None: break
            inizio = k
            for n, c in enumerate(G[k]):
                m, x = re.search(r'/MotoGP/([A-Z]+\d?)/', c.raw), SENZA_NOTE.sub('', c.raw).lower()
                if m and m[1] in SESSIONI: colonne[n] = SESSIONI[m[1]]
                elif n not in colonne and re.search(r'\bf?p1\b', x): colonne[n] = 'fp1'
                elif n not in colonne and re.search(r'\bf?p2\b', x): colonne[n] = 'fp2' if 'free practice' in s else 'pr'
                elif n not in colonne and 'time result' in x: colonne[n] = 'warmup' if 'warm' in s else 'pr' if re.search(r'/ practice( session)?$', s) else 'fp2'
        for g in G[inizio + 1:]:
            p = nomi.trova(g[j]) if j < len(g) else None
            for n, c in colonne.items():
                v = tempo_ms(re.sub(r'[^\d:.]', '', g[n].testo)) if p and n < len(g) else None
                if v and v > 60000: fuori.setdefault(c, {}).setdefault(p, v)
    return fuori


def qualifica(t, nomi):
    """righe della qualifica MotoGP dalla pagina italiana"""
    t = pulisci_it(t); indice = list(sezioni(t))
    for pos, _, righe in tabelle(t):
        p = percorso(indice, pos); s = ' / '.join(p).lower()
        if 'qualific' not in s or not REGINA.search(s) or re.search(r'moto ?[23e]\b', s): continue
        G = griglia(righe); i = next((i for i, g in enumerate(G[:3]) if _pilota(g) is not None and any(c.testo.strip().upper().startswith('Q2') for c in g)), None)
        if i is None: continue
        j = _pilota(G[i]); q = {k: next((n for n, c in enumerate(G[i]) if c.testo.strip().upper().startswith(k)), None) for k in ('Q1', 'Q2')}; fuori = []
        for g in G[i + 1:]:
            x = nomi.trova(g[j]) if j < len(g) else None
            if not x: continue
            v = lambda k: tempo_it(g[q[k]].testo) if q[k] is not None and q[k] < len(g) else None
            r = dict(p=x, pos=intero(g[0].testo), q1=v('Q1'), q2=v('Q2'))
            if r['pos'] or r['q1'] or r['q2']: fuori.append({k: v for k, v in r.items() if v is not None})
        if len(fuori) > 10: return fuori
    return []


def sprint(t, nomi):
    """giro più veloce e numero di giri della sprint dal riquadro della pagina italiana"""
    c = {m[1].strip(): m[2].strip() for m in re.finditer(r'\n\s*\|\s*([A-Za-z_0-9 ]+?)\s*=[ \t]*([^\n]*)', t[:14000])}
    n = next((k for k in range(1, 7) if 'sprint' in c.get(f'Classe{k}', '').lower()), None)
    if not n: return None, None
    chi = c.get(f'Fast_Pilota_{n}', '').strip('[]').split('|')[-1]; v = sorted(((somiglia(norma(chi), x), i) for i, x in nomi.nomi.items()), reverse=True) if chi else []
    tempo = tempo_it(testo(c.get(f'Fast_Tempo_{n}', '')))
    veloce = {k: x for k, x in dict(pilota=v[0][1], tempo=tempo, giro=intero(c.get(f'Fast_Giro_{n}', ''))).items() if x} if v and v[0][0] >= 0.86 and tempo else None
    return veloce, intero(c.get(f'Distanza_giri_{n}', ''))


def completa(A, cache):
    recenti = [s for s in A['stagioni'] if s['anno'] >= DAL]; curve = leggi(os.path.join(QUI, 'curve.json'))['piste']; conti = {}
    titoli = [g['fonti'][0][0] for s in recenti for g in s['gare']]; en = fonti.pagine(titoli, cache, blocco=12)
    with open(os.path.join(cache, 'langlinks.json')) as h: lingue = json.load(h)
    it = fonti.pagine([lingue[t]['it'] for t in titoli if lingue.get(t, {}).get('it')], cache, blocco=20, lingua='it')
    for s in recenti:
        nomi = Nomi(A, s)
        for g in s['gare']:
            nome = g['fonti'][0][0]; ingl, ital = en.get(nome), it.get(lingue.get(nome, {}).get('it'))
            c = conti.setdefault(s['anno'], {'qualifiche aggiunte': 0, 'prove': 0, 'warm-up': 0, 'giri veloci sprint': 0})
            p = prove(ingl['testo'], nomi) if ingl else {}
            if p: g['prove'] = {k: sorted(([x, v] for x, v in p[k].items()), key=lambda y: y[1]) for k in ('fp1', 'pr', 'fp2', 'fp3', 'sq', 'warmup') if p.get(k)}; c['prove'] += 'pr' in p; c['warm-up'] += 'warmup' in p
            if not ital: continue
            if not g.get('qualifica') and (q := qualifica(ital['testo'], nomi)): g['qualifica'] = sorted(q, key=lambda r: r.get('pos') or 999); c['qualifiche aggiunte'] += 1
            veloce, giri = sprint(ital['testo'], nomi)
            if g.get('sprint') and veloce: g['veloceSprint'] = veloce; c['giri veloci sprint'] += 1
            if not any(f[0] == ital['titolo'] for f in g['fonti']): g['fonti'].append([ital['titolo'], ital['rev']])
    for c in A['circuiti']:
        if c['id'] in curve: c['ufficiali'] = curve[c['id']]
    return conti


if __name__ == '__main__':
    A = leggi(FILE); conti = completa(A, sys.argv[1].rstrip('/')); scrivi(FILE, A); print(conti, os.path.getsize(FILE), 'byte')
