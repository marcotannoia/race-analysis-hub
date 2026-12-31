"""Costruisce l'archivio della classe regina del motomondiale (500cc/MotoGP) dalle fonti aperte.

uso: python3 costruisci.py <cartella-deposito> <file-uscita.json.gz>
Ogni piazzamento porta le letture disponibili: pagina della gara, tabella mondiale della stagione, pagina italiana della gara.
"""
import collections, gzip, json, re, sys, datetime
import estrai as E, estrai_it as I, fonti
from regole import punti_gara, regole, SPRINT
from unisci import Persone, accoppia, norma, slug, somiglia

ULTIMO = 2026
NAZIONI = json.loads(open(__file__.rsplit('/', 1)[0] + '/nazioni.json').read())
senza = lambda s: re.sub(r'\s*\([^)]*\)', '', s or '').strip()


def naz(b):
    if not b: return None
    k = re.sub(r'\s+\d{4}.*$', '', b).strip().lower(); return NAZIONI.get(k)


MODELLI = [(r'^(rg|rgv|rgb|rgs|tr|xr|xrh)[ -]?\d|suzuki|^team nava olio|^gsv|^gsx', 'Suzuki'), (r'^(yzr|yz|tz|ow)[ -]?\d|yamaha(?! forward)', 'Yamaha'), (r'^(ns|nsr|rs|nr|rc|rs500r)[ -]?\d.*|^honda', 'Honda'), (r'^(c5\d\d|gp500|v5\d\d|c\d\d)', 'Cagiva'), (r'^cagiva', 'Cagiva'), (r'^mv ?500|^mv agusta', 'MV Agusta'),
           (r'^(h1r|kr500)', 'Kawasaki'), (r'^kawasaki', 'Kawasaki'), (r'^rr500', 'Harley-Davidson'), (r'^(kr\d+v|proton|modenas|kr3|team kr)', 'Team KR'), (r'^aprilia', 'Aprilia'), (r'^ducati', 'Ducati'), (r'^bmw', 'BMW'), (r'^v[ -]?(70|90|115)|^paton|^team paton', 'Paton'), (r'^ilmor', 'Ilmor'),
           (r'^m[uü]?z\b', 'MuZ'), (r'^elf', 'Elf'), (r'^norton|^manx|^roton', 'Norton'), (r'^triumph', 'Triumph'), (r'^ajs', 'AJS'), (r'^vincent', 'Vincent'), (r'^k[oö]nig', 'König'), (r'^morbidelli', 'Morbidelli'), (r'^sanvenero', 'Sanvenero'), (r'^matchless', 'Matchless'), (r'^honda', 'Honda'), (r'^librenti', 'Librenti'), (r'^rudge', 'Rudge'), (r'^jawa', 'Jawa'), (r'^md211', 'Moriwaki')]
COMPOSTI = re.compile(r'^(roc|harris|tsr|forward|ftr|bqr|seeley|fior|chevallier|bakker|elf|bimota|paton|petty|kettle|drixton|art\b|ioda|suter|nico|niko|nicco|pbm|spondon|padgett|cunningham|crooks|harrow|seel|maxton|granby|riemanoc|jada|tws|suzuki-|honda drixton|yamaha forward|matchless-metisse|norton-|velocette-|bsa-|triton)', re.I)


def costruttore(testo_moto, link=None):
    """nome della casa; i telaisti con motore altrui (ROC Yamaha, Seeley-Matchless) restano una voce propria"""
    m = re.sub(r'[\[\]]', '', testo_moto or '').strip(' -–')
    if not m or re.match(r'\+|source|retire|(moto|various|n\.?d\.?|solo?|sidecar)$', m, re.I): return None
    m = re.sub(r"\s+named after.*$", '', m)
    m = re.split(r'\s*/\s*', m)[0].strip()
    m = {'Yamaha Motor Company': 'Yamaha', 'BSA motorcycles': 'BSA', 'Harris-Yamaha': 'Harris Yamaha', 'ROC-Yamaha': 'ROC Yamaha', 'F.A.N.': 'FAN', 'Yamaha Forward': 'Forward Yamaha', 'Proton Holdings': 'Team KR', 'S&B Suter': 'Suter', 'Harris Performance Products': 'Harris WCM', 'FTR Moto': 'FTR', 'Forward Racing': 'Forward Yamaha', 'Moriwaki Engineering': 'Moriwaki'}.get(m, m)
    if COMPOSTI.match(m) and not re.match(r'^elf|^paton', m, re.I): return m.replace('Metisse', 'Métisse') if 'Metisse' in m else m
    for p, n in MODELLI:
        if re.search(p, m, re.I): return n
    if link in ('Suzuki', 'Honda', 'Yamaha Motor Company') and re.search(r'team|racing|ecurie|scuderia|club|motul|heron|sieker|hauser|nenning|frankonia', m, re.I): return link.replace(' Motor Company', '')
    if re.search(r'team|racing|scuderia', m, re.I): return None
    return m


def nome_gara(t):
    t = re.sub(r'^\d{4} ', '', senza(t)); t = re.sub(r'^motorcycle grand prix of (the )?', '', t, flags=re.I)
    return re.sub(r'\s+(motorcycle )?grand prix$', '', t, flags=re.I).strip()


class Archivio:
    def __init__(s, cartella):
        s.c = cartella; s.P = Persone(); s.stagioni = []; s.discordanze = []; s.conti = collections.Counter(); s.doppie = []; s.corrette = []; s.risolte = []; s.utili = {}

    def leggi(s):
        anni = list(range(1949, ULTIMO + 2))
        s.S = {a: p for a in anni for p in [fonti.pagine([E.titolo_stagione(a) for a in anni], s.c)[E.titolo_stagione(a)]]}
        s.cal = {a: E.calendario(s.S[a]['testo'], a) for a in anni}; s.mond = {a: E.mondiale(s.S[a]['testo'], a) for a in anni if a <= ULTIMO}
        titoli = {g['link'] for m in s.mond.values() for g in m['gare'] if g['link']} | {x['pagina'] for a, c in s.cal.items() if a <= ULTIMO for x in c if x.get('pagina')}
        with open(s.c + '/titoli-en.json') as h: elenco = json.load(h)
        s.W = {**fonti.pagine(elenco, s.c), **fonti.pagine(titoli - set(elenco), s.c)}
        with open(s.c + '/titoli-it.json') as h: s.IT = fonti.pagine(json.load(h), s.c, lingua='it')
        s.it_anno = collections.defaultdict(list)
        for k, v in s.IT.items():
            if v and '{{gara del motomondiale' in v['testo'].lower():
                q = I.riquadro(v['testo']); c = I.classifiche(v['testo'])
                if c: s.it_anno[int(k[-4:])].append((k, v, q, c))
        with open(s.c + '/link-identita.json') as h: s.RID = fonti.pagine(json.load(h), s.c, blocco=50, testo=False)

    def art(s, l):
        t = (s.RID.get(l) or {}).get('titolo') if l else None
        return None if t and re.search(r'^\d{4} |\bseason$|\bTT$|grand prix', t, re.I) else t  # il collegamento porta a una stagione, non a una persona

    def persona(s, x, it=False):
        if it: x['k'] = s.P.chiave(x['nome'])
        else: a = s.art(x['link']); x['k'] = s.P.chiave(x['nome'] if a else senza(x['link'] or x['nome']), a)
        return x

    def allinea(s, a):
        """colonne della tabella mondiale -> righe del calendario, nello stesso ordine"""
        col = s.mond[a]['gare']; cal = s.cal[a]; n, m = len(col), len(cal)
        def p(g, c):
            v = 0
            if g['link'] and c.get('pagina') == g['link']: v += 6
            if g['link'] and c.get('serie') and norma(c['serie']) == norma(re.sub(r'^\d{4} ', '', g['link'])): v += 4
            if g['link'] and c.get('nome') and norma(c['nome']).replace(' motorcycle', '') in norma(g['link']).replace(' motorcycle', ''): v += 3
            if c.get('vincitore'): v += 1
            if naz(g['naz']) and naz(g['naz']) == naz(c.get('bandiera')): v += 1
            return v
        B = [[-1e9] * (m + 1) for _ in range(n + 1)]
        for j in range(m + 1): B[0][j] = 0
        for i in range(1, n + 1):
            for j in range(i, m + 1): B[i][j] = max(B[i][j - 1], B[i - 1][j - 1] + p(col[i - 1], cal[j - 1]))
        o = {}; i, j = n, m
        while i:
            if B[i][j] == B[i][j - 1] and j > i: j -= 1
            else: o[i - 1] = cal[j - 1]; i -= 1; j -= 1
        return o

    def pagina_it(s, a, c, sch, vincitore):
        best = (0, None)
        for x in s.it_anno[a]:
            k, v, q, cl = x; p = 0
            if q.get('data') and c.get('data'):
                g = abs((datetime.date.fromisoformat(q['data']) - datetime.date.fromisoformat(c['data'])).days); p += 4 if g == 0 else 2 if g <= 2 else -2
            if q.get('round') == c['round']: p += 1
            vi = next((r for r in cl.get('gara', []) if r['pos'] == 1), None)
            if vi and vincitore and somiglia(norma(vi['nome']), norma(vincitore)) > .8: p += 2
            if p > best[0]: best = (p, x)
        return best[1] if best[0] >= 3 else None

    def presenze(s):
        """chi compare nelle stesse classifiche: serve a non confondere gli omonimi"""
        s.cl_en = {}
        for t, p in s.W.items():
            if p and p['titolo'] not in s.cl_en: s.cl_en[p['titolo']] = E.classifiche(p['testo'])
        liste = [(('en', t, k), v, False) for t, c in s.cl_en.items() for k, v in c.items()] + [(('tb', a), m['piloti'], False) for a, m in s.mond.items()] + [(('it', x[0], k), v, True) for L in s.it_anno.values() for x in L for k, v in x[3].items()]
        for nome, v, it in liste:
            for x in v: s.P.presenze[s.persona(x, it)['k']].add(nome)

    def stagione(s, a):
        M = s.mond[a]; al = s.allinea(a); gare = []; tab = punti_gara(a)
        for x in M['piloti']: s.persona(x)
        for j, g in enumerate(M['gare']):
            c = al[j]; pag = s.W.get(g['link']) if g['link'] else None
            if pag and not pag['titolo'].startswith(str(a)): pag = None
            if (not pag or not s.cl_en[pag['titolo']]) and c.get('pagina') and c['pagina'] != g['link'] and s.W.get(c['pagina']): pag = s.W[c['pagina']]
            cl = s.cl_en[pag['titolo']] if pag else {}; sch = E.scheda(pag['testo']) if pag else {}
            righe = {k: [s.persona(x) for x in v] for k, v in cl.items()}
            tabella = []
            for x in M['piloti']:
                p, e, pole, fv, sp = x['caselle'][j]; mz = x['mezzi'].get(j, x)
                if p or e or sp: tabella.append(dict(k=x['k'], nome=x['nome'], pos=p, esito=e, pole=pole, veloce=fv, sprint=sp, moto=mz['moto'], moto_link=mz['moto_link'], team=mz['team'], naz=x['naz']))
            vinc = next((x['nome'] for x in tabella if x['pos'] == 1), None)
            it = s.pagina_it(a, c, sch, vinc); qi = it[2] if it else {}; ci = it[3] if it else {}
            for v in ci.values(): [s.persona(x, True) for x in v]
            gara = dict(round=j + 1, round_stagione=c['round'], sigla=g['sigla'].strip('.'), nome=nome_gara(c['nome'] if a < 2012 else g['link'] or c['nome']), serie=c.get('serie'), ufficiale=c.get('ufficiale'), data=c['data'], circuito_link=c.get('circuito'), circuito_testo=c.get('luogo'), bandiera=c.get('bandiera') or g['naz'],
                        km=sch.get('km') or qi.get('km'), giri=qi.get('giri'), meteo_testo=qi.get('meteo'), tipo_circuito=qi.get('tipo_circuito'), bagnata=bool(g['bagnata'] or g['colore']), nome_it=re.sub(r'\s*\d{4}$', '', re.sub(r' motociclistico', '', it[0])) if it else None, fonti=[])
            for p in [pag, it[1] if it else None]:
                if p: gara['fonti'].append([p['titolo'], p['rev']])
            alt = {x for x in (sch.get('data') and E.data_iso(sch['data'], a), qi.get('data'), c.get('data_altra')) if x and x != gara['data']}
            if alt:
                voti = collections.Counter([gara['data'], sch.get('data') and E.data_iso(sch['data'], a), qi.get('data'), c.get('data_altra')]); voti.pop(None, None); m = voti.most_common(1)[0]
                if m[1] >= 2 and voti[gara['data']] < m[1]: gara['data'] = m[0]
                gara['date_discordanti'] = sorted(d for d in voti if d != gara['data'])
            gara['gara'] = s.fondi(a, gara, 'gara', righe.get('gara', []), tabella, ci.get('gara', []), tab)
            if a >= 2023:
                st = [dict(x, pos=x['sprint'], esito=None) for x in tabella if x['sprint']]
                gara['sprint'] = s.fondi(a, gara, 'sprint', righe.get('sprint', []), st, ci.get('sprint', []), SPRINT)
            q = righe.get('qualifica')
            if q: gara['qualifica'] = [dict(k=x['k'], pos=x['pos'], q1=x['q1'], q2=x['q2'], griglia=x['griglia'], num=x['num']) for x in q if x['pos'] or x['griglia']]
            for nome, campo in (('pole', 'pole'), ('veloce', 'veloce')):
                v = []
                m = [x['k'] for x in tabella if x.get(campo)]
                if a >= 1949 and len(m) == 1 and not (nome == 'pole' and a < 1974): v.append(m[0])
                for f in (sch, qi):
                    if not f.get(nome): continue
                    n = norma(f[nome]['nome']); cand = max(gara['gara'], key=lambda r: somiglia(n, norma(r['nome'])), default=None)
                    if cand and somiglia(n, norma(cand['nome'])) > .8: v.append(cand['k'])
                if v:
                    conta = collections.Counter(s.P.trova(k) for k in v); k, nn = conta.most_common(1)[0]
                    gara[nome] = dict(k=k, letture=len(v), concordi=nn, tempo=sch.get(nome + '_tempo') or qi.get(nome + '_tempo'), giro=(sch.get('veloce_giro') or qi.get('veloce_giro')) if nome == 'veloce' else None)
                    if sch.get(nome + '_tempo') and qi.get(nome + '_tempo') and sch[nome + '_tempo'] != qi[nome + '_tempo']: gara[nome]['tempo_altro'] = qi[nome + '_tempo']
            fin = [r for r in gara['gara'] if r['pos']]
            if not fin: gara['annullata'] = True
            gara['giri'] = max((r['giri'] or 0 for r in fin), default=0) or gara['giri']
            gare.append(gara)
        isc = E.iscritti(s.S[a]['testo'], a, len(s.cal[a]))
        for x in isc: s.persona(x)
        conta = {c['round']: j + 1 for j, c in al.items()}
        s.stagioni.append(dict(anno=a, regole=regole(a), fonte=[s.S[a]['titolo'], s.S[a]['rev']], gare=gare, piloti=[dict(k=x['k'], pos=x['pos'], punti=x['punti'], lordi=x['lordi'], moto=x['moto'], moto_link=x['moto_link'], team=x['team'], naz=x['naz']) for x in M['piloti']],
                               iscritti=[dict(k=x['k'], num=x['num'], team=x['team'], team_link=x['team_link'], moto=x['moto'], modello=x['modello'], gomme=x['gomme'], gare=[conta[n] for n in (x['gare'] or []) if n in conta]) for x in isc],
                               costruttori=E.altra_classifica(s.S[a]['testo'], a, 'costruttori'), squadre=E.altra_classifica(s.S[a]['testo'], a, 'squadre')))

    def fondi(s, a, gara, tipo, R, T, IT, tab):
        """una riga per pilota con le letture delle tre fonti e la decisione sul piazzamento"""
        visti = {}
        for x in R:  # un pilota ripetuto al posto di un altro: la tabella mondiale dice chi manca
            if x['k'] in visti and x['pos']:
                for y in (x, visti[x['k']]):
                    m = next((t for t in T if t['pos'] == y['pos'] and s.P.trova(t['k']) != s.P.trova(y['k'])), None)
                    if m and not any(s.P.trova(m['k']) == s.P.trova(z['k']) and z['pos'] for z in R): s.corrette.append((a, gara['round'], tipo, y['nome'], y['pos'], m['nome'])); y.update(k=m['k'], nome=m['nome'], num=None, moto=m['moto'], team=m['team'], naz=m['naz']); break
            visti.setdefault(x['k'], x)
        R = [x for i, x in enumerate(R) if not any(z['k'] == x['k'] and z['pos'] for z in R[:i])]
        righe = [dict(k=x['k'], nome=x['nome'], en=x, tb=None, it=None) for x in R]
        for x in righe: x.update(pos=x['en']['pos'], esito=x['en']['esito'], moto=x['en']['moto'])
        for altri, dove in ((T, 'tb'), (IT, 'it')):
            c, _, resto = accoppia(s.P, righe, altri) if righe else ([], [], list(altri))
            for x, y in c: x[dove] = y; x['pos'] = x['pos'] or y['pos']
            for y in resto:
                n = dict(k=y['k'], nome=y['nome'], en=None, tb=None, it=None, pos=y['pos'], esito=y.get('esito'), moto=y.get('moto')); n[dove] = y; righe.append(n)
        out = []
        for x in righe:
            let = {d: (x[d]['pos'] or x[d].get('esito')) for d in ('en', 'tb', 'it') if x[d] and (x[d]['pos'] or x[d].get('esito'))}
            v = collections.Counter(let.values()); scelta, n = v.most_common(1)[0] if v else (None, 0)
            soli = {k for k in v if isinstance(k, int)}
            if not let: continue
            if len(v) > 1 and n == 1:  # nessuna maggioranza: vale la lettura più specifica, segnalata come discorde
                scelta = let.get('en') or let.get('it') or let.get('tb')
            stato = 'confermato' if n >= 2 and len(v) == 1 else 'maggioranza' if n >= 2 else 'una_fonte' if len(let) == 1 else 'discorde'
            if not soli and stato in ('discorde', 'maggioranza'): stato = 'confermato' if len(let) > 1 else stato  # ritirato/non partito: differenza di dicitura, non di risultato
            e, i, t = x['en'] or {}, x['it'] or {}, x['tb'] or {}
            pos = scelta if isinstance(scelta, int) else None; scelta = scelta if pos else {'DNA': 'WD', 'NEL': 'EX'}.get(scelta.strip(), scelta.strip()); g1, g2 = e.get('griglia'), i.get('griglia')
            if g1 and g2: s.conti['griglia uguale' if g1 == g2 else 'griglia diversa'] += 1
            r = dict(k=x['k'], nome=x['nome'], naz=e.get('naz') or t.get('naz') or i.get('naz'), pos=pos, esito=None if pos else scelta, stato=stato, num=e.get('num') or i.get('num'), moto=e.get('moto') or i.get('moto') or t.get('moto'), moto_link=e.get('moto_link') or t.get('moto_link'), moto_tb=t.get('moto'), team=e.get('team') or t.get('team') or i.get('team'),
                     giri=e.get('giri') if e.get('giri') is not None else i.get('giri'), tempo=e.get('tempo') or i.get('tempo'), griglia=g1 or g2, griglia_altra=g2 if g1 and g2 and g1 != g2 else None, motivo=i.get('motivo'), punti_pagina=e.get('punti') if e else i.get('punti'), pitlane=e.get('pitlane') or False)
            if stato in ('discorde', 'maggioranza'): r['letture'] = let; s.discordanze.append((a, gara['round'], tipo, x['nome'], stato, let))
            s.conti[f'{tipo} {stato}' + ('' if pos else ' (non classificato)')] += 1; out.append(r)
        return sorted(out, key=lambda r: (r['pos'] is None, r['pos'] or 0, r['nome']))

    def arbitra(s, P):
        """letture discordi: se una sola fa tornare il totale ufficiale della stagione, è quella giusta"""
        for st in s.stagioni:
            tab = st['regole']['punti']; val = lambda n, t: (t[n - 1] if isinstance(n, int) and n <= len(t) else 0)
            tot = {P(x['k']): x['lordi'] or x['punti'] or 0 for x in reversed(st['piloti'])}; som = collections.Counter(); dub = collections.defaultdict(list)
            for g in st['gare']:
                for t, tb in (('gara', tab), ('sprint', SPRINT)):
                    for r in g.get(t, []):
                        p = P(r['k']); som[p] += r['punti_pagina'] if r['punti_pagina'] else val(r['pos'], tb)
                        if r['stato'] == 'discorde' and len(set(r['letture'].values())) > 1: dub[p].append((g, t, tb, r))
            for p, L in dub.items():
                if len(L) != 1 or p not in tot: continue
                g, t, tb, r = L[0]; ora = r['punti_pagina'] if r['punti_pagina'] else val(r['pos'], tb); buone = {x for x in r['letture'].values() if abs(som[p] - ora + val(x, tb) - tot[p]) < .01}
                if len(buone) == 1:
                    x = buone.pop(); r['stato'] = 'confermato_dai_punti'; r['pos'] = x if isinstance(x, int) else None; r['esito'] = None if r['pos'] else x; r['punti_pagina'] = float(val(x, tb)); s.risolte.append((st['anno'], g['round'], t, r['nome'], r['letture'], x))

    # ---------- chiusura: identità definitive, punti, anagrafiche ----------
    def chiudi(s):
        T = s.P.trova; righe = [(st, g, t, r) for st in s.stagioni for g in st['gare'] for t in ('gara', 'sprint') for r in g.get(t, [])]
        nomi = collections.defaultdict(collections.Counter); bandiere = collections.defaultdict(collections.Counter)
        for k, c in s.P.nomi.items(): nomi[T(k)].update(c)
        for st, g, t, r in righe:
            if naz(r['naz']): bandiere[T(r['k'])][naz(r['naz'])] += 1
        for st in s.stagioni:
            for x in st['piloti']:
                if naz(x['naz']): bandiere[T(x['k'])][naz(x['naz'])] += 2
        # la stessa persona due volte nella stessa gara: si tiene una riga sola
        for st in s.stagioni:
            for g in st['gare']:
                for t in ('gara', 'sprint'):
                    v = {}
                    for r in g.get(t, []):
                        k = T(r['k'])
                        if k in v:
                            s.conti['righe doppie'] += 1; a = v[k]
                            if r['pos'] and not a['pos']: v[k] = r
                            elif r['pos'] and a['pos'] and r['pos'] != a['pos']: a['stato'] = 'discorde'; a.setdefault('letture', {})['doppia'] = r['pos']; s.doppie.append((st['anno'], g['round'], a['nome'], a['pos'], r['nome'], r['pos']))
                        else: v[k] = r
                    if t in g: g[t] = list(v.values())
        # articoli e schede dei piloti
        arte = {T(k): a for k, a in s.P.art.items()}; q = {k: next((v['q'] for v in s.RID.values() if v and v['titolo'] == a and v.get('q')), None) for k, a in arte.items()}
        circ = {g['circuito_link'] for st in s.stagioni for g in st['gare'] if g['circuito_link']} | {c['circuito'] for c in s.cal[ULTIMO + 1] if c.get('circuito')}; serie = {g['serie'] for st in s.stagioni for g in st['gare'] if g['serie']} | {c['serie'] for c in s.cal[ULTIMO + 1] if c.get('serie')}
        LK = fonti.pagine(circ | serie, s.c, blocco=50, testo=False); WD = fonti.wikidata([x for x in q.values()] + [v['q'] for v in LK.values() if v], s.c)
        val = lambda w, p: ((WD.get(w) or {}).get('c', {}).get(p) or [None])[0]
        def giorno(w, p):
            v = val(w, p)
            if not v: return None
            m = re.match(r'\+(\d{4})-(\d\d)-(\d\d)', v['time']); return None if not m else m[0][1:] if v['precision'] >= 11 else m[1] if v['precision'] == 9 else None
        usati = collections.Counter(); pid = {}; piloti = []
        in_uso = {T(r['k']) for *_, r in righe} | {T(x['k']) for st in s.stagioni for x in st['piloti'] + st['iscritti']}
        ordine = collections.Counter(T(r['k']) for *_, r in righe)
        for k in sorted(in_uso, key=lambda k: (-(k in arte), -ordine[k], k)):
            nome = senza(arte[k]) if k in arte else max(nomi[k].items(), key=lambda z: (z[1], len(z[0])))[0]; b = slug(nome); usati[b] += 1; i = b if usati[b] == 1 else f'{b}-{usati[b]}'; pid[k] = i; w = q.get(k)
            n1 = giorno(w, 'P569'); n2 = giorno(w, 'P570')
            piloti.append(dict(id=i, nome=nome, naz=bandiere[k].most_common(1)[0][0] if bandiere[k] else None, nascita=n1, morte=n2, wikidata=w, pagina=arte.get(k), altri=sorted({n for n in nomi[k] if norma(n) != norma(nome)})[:4] or None))
        P = lambda k: pid[T(k)]
        # circuiti
        circuiti = {}; circuiti_id = {}; usc = collections.Counter()
        def circuito(l, testo_c, bandiera):
            v = LK.get(l) if l else None; ch = (v or {}).get('titolo') or l or testo_c
            if ch not in circuiti:
                w = (v or {}).get('q'); c = val(w, 'P625'); nome = senza(ch); b = slug(nome); usc[b] += 1
                circuiti[ch] = dict(id=b if usc[b] == 1 else f'{b}-{usc[b]}', nome=nome, naz=naz(bandiera), lat=round(c['latitude'], 5) if c else None, lon=round(c['longitude'], 5) if c else None, wikidata=w)
            if l and l not in circuiti[ch].setdefault('link', []): circuiti[ch]['link'].append(l)
            circuiti_id[circuiti[ch]['id']] = circuiti[ch]; circuiti[ch]['naz'] = circuiti[ch]['naz'] or naz(bandiera); return circuiti[ch]['id']
        case = collections.defaultdict(collections.Counter)
        def casa(t, l=None):
            n = costruttore(t, l)
            if not n: return None
            case[slug(n)][n] += 1; return slug(n)
        s.verifica = []; stagioni = []; s.arbitra(P)
        for st in s.stagioni:
            a = st['anno']; tab = st['regole']['punti']; somma = collections.Counter(); per_gara = collections.defaultdict(list); gare = []
            casa_pilota = {}
            for x in st['iscritti']: casa_pilota.setdefault(P(x['k']), casa(x['moto']))
            for x in st['piloti']: casa_pilota[P(x['k'])] = casa(x['moto'], x['moto_link']) or casa_pilota.get(P(x['k']))
            for g in st['gare']:
                h = {k: g.get(k) for k in ('round', 'round_stagione', 'sigla', 'nome', 'nome_it', 'ufficiale', 'data', 'km', 'giri', 'meteo_testo', 'tipo_circuito', 'fonti', 'date_discordanti', 'annullata')}; h['bagnata'] = g['bagnata'] or None
                h['circuito'] = circuito(g['circuito_link'], g['circuito_testo'], g['bandiera']); h['naz'] = naz(g['bandiera']) or circuiti_id[h['circuito']]['naz']
                for nome in ('pole', 'veloce'):
                    if g.get(nome): h[nome] = dict(pilota=P(g[nome]['k']), tempo=g[nome]['tempo'], giro=g[nome].get('giro'), letture=g[nome]['letture'], concordi=g[nome]['concordi'], tempo_altro=g[nome].get('tempo_altro'))
                for t in ('gara', 'sprint'):
                    if t not in g: continue
                    o = []; tb = tab if t == 'gara' else SPRINT
                    for r in g[t]:
                        p = P(r['k']); att = (tb[r['pos'] - 1] if r['pos'] and r['pos'] <= len(tb) else 0) + (1 if a == 1949 and t == 'gara' and r['pos'] and h.get('veloce') and h['veloce']['pilota'] == p else 0)
                        pt = r['punti_pagina'] if r['punti_pagina'] is not None and (r['punti_pagina'] or not att) else att
                        if r['punti_pagina'] is None: pt = att
                        somma[p] += pt; per_gara[p].append((g['round'], pt))
                        o.append({k: v for k, v in dict(p=p, pos=r['pos'], esito=r['esito'], num=r['num'], casa=casa(r['moto'], r['moto_link']) or casa(r['moto_tb']) or casa_pilota.get(p), moto=re.sub(r'[\[\]]', '', r['moto'] or '') or None, team=re.sub(r'[\[\]]', '', r['team'] or '') or None, giri=r['giri'], tempo=r['tempo'], griglia=r['griglia'], griglia_altra=r['griglia_altra'], pitlane=r['pitlane'] or None, motivo=r['motivo'], punti=pt or None, punti_attesi=att if att != pt else None, stato={'confermato': None}.get(r['stato'], r['stato']), letture=r.get('letture')).items() if v is not None})
                    h[t] = o
                if g.get('qualifica'): h['qualifica'] = [{k: v for k, v in dict(p=P(x['k']), pos=x['pos'], q1=x['q1'], q2=x['q2'], griglia=x['griglia']).items() if v is not None} for x in g['qualifica']]
                gare.append({k: v for k, v in h.items() if v is not None})
            # risultati utili: quanti migliori piazzamenti contavano (sull'anno o per metà stagione), dedotto dai totali ufficiali
            uff_n = {P(x['k']): x['punti'] or 0 for x in reversed(st['piloti'])}; dif = [p for p, u in uff_n.items() if u and abs(somma[p] - u) >= .01]; ng = len(st['gare']); utili = meta = None
            def scarta(p, n, h=None):
                gr = [[v for r, v in per_gara[p]]] if h is None else [[v for r, v in per_gara[p] if r <= h], [v for r, v in per_gara[p] if r > h]]
                return sum(sum(sorted(v, reverse=True)[:n]) for v in gr)
            if dif:
                prove = [(sum(abs(scarta(p, n, h) - uff_n[p]) < .01 for p in dif), h is None, n, h) for h in (None, ng // 2, ng - ng // 2) for n in range(2, ng) if all(scarta(p, n, h) >= u - .01 for p, u in uff_n.items() if p not in dif)]
                m = max(prove, default=(0, True, None, None), key=lambda z: z[:3]); utili, meta = (m[2], m[3]) if m[0] >= max(1, len(dif) * .4) else (None, None)
            s.utili[a] = (utili, meta) if meta else utili
            netto = lambda p: scarta(p, utili, meta) if utili else somma[p]
            fin = []; visti = set()
            for x in st['piloti']:
                p = P(x['k'])
                if p in visti: continue
                visti.add(p); uff = x['lordi'] or x['punti'] or 0; torna = abs(somma[p] - uff) < .01 or abs(netto(p) - (x['punti'] or 0)) < .01; s.conti['totale punti ' + ('uguale' if torna else 'diverso')] += 1
                if not torna: s.verifica.append((a, p, 'calcolati', somma[p], 'ufficiali', x['lordi'], x['punti']))
                fin.append({k: v for k, v in dict(p=p, pos=x['pos'], punti=x['punti'] or 0, lordi=x['lordi'], casa=casa(x['moto'], x['moto_link']) or casa_pilota.get(p), team=re.sub(r'[\[\]]', '', x['team'] or '') or None, ricalcolati=None if torna else somma[p]).items() if v is not None})
            isc = [{k: v for k, v in dict(p=P(x['k']), num=x['num'], team=re.sub(r'[\[\]]', '', x['team'] or '') or None, casa=casa(x['moto']), modello=x['modello'], gomme=x['gomme'], gare=x['gare'] or None).items() if v is not None} for x in st['iscritti']]
            # due squadre gemelle nella stessa cella: vale quella scritta accanto al pilota nelle gare
            scritte = collections.defaultdict(collections.Counter)
            for h in gare:
                for r in h['gara']:
                    if r.get('team'): scritte[r['p']][r['team']] += 1
            for x in isc + fin:
                m = scritte[x['p']].most_common(1)
                if m and x.get('team') and len(x['team']) > len(m[0][0]) + 5 and norma(m[0][0]) in norma(x['team']): x['team'] = m[0][0]
            pul = lambda L, c: [{k: v for k, v in dict(pos=x['pos'], id=casa(x['nome'], x['link']) if c else slug(re.sub(r'[\[\]]', '', x['nome'])), nome=re.sub(r'[\[\]]', '', x['nome']).replace(' Motor Company', ''), punti=x['punti'], lordi=x['lordi']).items() if v is not None} for x in L]
            stagioni.append(dict(anno=a, regole=dict(st['regole'], utili=utili, **({'utili_fino_a': meta} if meta else {})), fonte=st['fonte'], gare=gare, piloti=fin, iscritti=isc, costruttori=pul(st['costruttori'], True), squadre=pul(st['squadre'], False)))
        for st in stagioni:
            for h in st['gare']: h['naz'] = h.get('naz') or circuiti_id[h['circuito']]['naz']
        a = ULTIMO + 1; t = s.S[a]['testo']
        # chi debutta nella classe regina non ha ancora una scheda
        isc27 = E.iscritti(t, a, 22); s.RID.update(fonti.pagine([x['link'] for x in isc27 if x['link'] and x['link'] not in s.RID], s.c, blocco=50, testo=False))
        for x in isc27: s.persona(x)
        for x in isc27:
            if T(x['k']) in pid: continue
            v = s.RID.get(x['link']) or {}; nome = senza(v.get('titolo') or x['nome']); w = v.get('q')
            if w: WD.update(fonti.wikidata([w], s.c))
            b = slug(nome); usati[b] += 1; pid[T(x['k'])] = i = b if usati[b] == 1 else f'{b}-{usati[b]}'; piloti.append(dict(id=i, nome=nome, naz=naz(x['naz']), nascita=giorno(w, 'P569'), morte=None, wikidata=w, pagina=v.get('titolo'), altri=None))
        LE_MANS = circuiti.get('Circuit de la Sarthe') or circuiti.get('Bugatti Circuit')
        if LE_MANS: LE_MANS['nome'] = 'Circuit Bugatti (Le Mans)'
        futuro = dict(anno=a, regole=regole(a), fonte=[s.S[a]['titolo'], s.S[a]['rev']], calendario=[dict(round=c['round'], data=c['data'], nome=nome_gara(c['serie'] or c['nome']), ufficiale=c['ufficiale'], circuito=circuito(c.get('circuito'), c['luogo'], c['bandiera']), naz=naz(c['bandiera'])) for c in s.cal[a]],
                 iscritti=[dict(p=P(x['k']), nome=x['nome'], naz=naz(x['naz']), num=x['num'], team=x['team'], casa=casa(x['moto']), modello=x['modello'], pagina=s.art(x['link']) or x['link']) for x in isc27])
        return dict(versione=1, fonti=dict(wikipedia='CC BY-SA 4.0', wikidata='CC0 1.0'), stagioni=stagioni, futuro=futuro, piloti=piloti, circuiti=sorted(circuiti.values(), key=lambda c: c['id']), costruttori=[dict(id=k, nome=c.most_common(1)[0][0]) for k, c in sorted(case.items())],
                    serie={norma(l): dict(q=(LK.get(l) or {}).get('q')) for l in serie})


if __name__ == '__main__':
    A = Archivio(sys.argv[1]); A.leggi(); A.presenze()
    for a in range(1949, ULTIMO + 1): A.stagione(a)
    D = A.chiudi()
    with gzip.GzipFile(sys.argv[2], 'wb', 9, mtime=0) as h: h.write(json.dumps(D, ensure_ascii=False, separators=(',', ':')).encode())
    print('utili', {k: v for k, v in A.utili.items() if v}); print(A.verifica)
    print(json.dumps(dict(A.conti), ensure_ascii=False)); print('discordi', len([x for x in A.discordanze if x[4] == 'discorde']), 'totali diversi', len(A.verifica))
