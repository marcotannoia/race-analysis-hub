"""Pagine di Wikipedia (CC BY-SA 4.0) e schede Wikidata (CC0), conservate in una cartella locale con la revisione letta."""
import hashlib, json, os, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

AGENTE = {'User-Agent': 'archivio-gp-ricerca/1.0'}
PAUSA = 7  # secondi tra due richieste: sotto il limite che Wikimedia applica a chi non è registrato
_ultima = 0.0


def chiedi(url, dati=None, tentativi=8):
    global _ultima
    for t in range(tentativi):
        time.sleep(max(0, _ultima + PAUSA - time.time())); _ultima = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=dati, headers=AGENTE), timeout=60) as r:
                d = json.load(r)
            if 'error' not in d: return d
        except urllib.error.HTTPError as e:
            time.sleep(min(60, max(5 * (t + 1), int(e.headers.get('Retry-After') or 0)))); continue
        except (OSError, ValueError): pass
        time.sleep(2 * (t + 1))
    raise RuntimeError('fonte non disponibile: ' + url[:120])


def _deposito(cartella, nome, chiave, leggi):
    os.makedirs(cartella, exist_ok=True)
    f = os.path.join(cartella, f'{nome}-{hashlib.sha1(chiave.encode()).hexdigest()[:16]}.json')
    if os.path.exists(f):
        with open(f) as h: return json.load(h)
    d = leggi()
    with open(f, 'w') as h: json.dump(d, h)
    return d


_letti = {}


def _presenti(cartella, nome):
    """tutte le voci già in deposito, qualunque sia il gruppo con cui furono chieste"""
    k = (cartella, nome); c = _letti.setdefault(k, {'file': set(), 'voci': {}})
    for f in sorted(os.listdir(cartella)) if os.path.isdir(cartella) else []:
        if f.startswith(nome + '-') and f.endswith('.json') and f not in c['file']:
            c['file'].add(f)
            with open(os.path.join(cartella, f)) as h: c['voci'].update(json.load(h))
    return c['voci']


def pagine(titoli, cartella, blocco=25, testo=True, lingua='en'):
    """titolo -> {titolo, rev, data, q, testo}, oppure None se la pagina non esiste"""
    titoli = sorted(set(titoli)); fuori = {}

    def leggi(b):
        q = dict(action='query', format='json', formatversion=2, prop='revisions|pageprops', rvprop='ids|timestamp' + ('|content' if testo else ''),
                 rvslots='main', ppprop='wikibase_item', redirects=1, titles='|'.join(b), maxlag=5)
        if not testo: q.pop('rvslots')
        d = chiedi(f'https://{lingua}.wikipedia.org/w/api.php', urllib.parse.urlencode(q).encode())
        if 'batchcomplete' not in d and len(b) > 1:  # risposta troppo grande: si divide
            m = len(b) // 2; return {**leggi(b[:m]), **leggi(b[m:])}
        q = d['query']; verso = {x['from']: x['to'] for x in q.get('normalized', []) + q.get('redirects', [])}
        per = {p['title']: p for p in q.get('pages', [])}; o = {}
        for t in b:
            u = t
            for _ in range(4): u = verso.get(u, u)
            p = per.get(u)
            if not p or not p.get('revisions'): o[t] = None; continue
            r = p['revisions'][0]; o[t] = dict(titolo=u, rev=r['revid'], data=r['timestamp'], q=p.get('pageprops', {}).get('wikibase_item'))
            if testo: o[t]['testo'] = r['slots']['main']['content']
        return o

    nome = lingua if testo else 'id'; gia = _presenti(cartella, nome); fuori.update({t: gia[t] for t in titoli if t in gia}); titoli = [t for t in titoli if t not in gia]
    blocchi = [titoli[i:i + blocco] for i in range(0, len(titoli), blocco)]
    with ThreadPoolExecutor(1) as ex:  # una richiesta per volta: è la regola di cortesia di Wikimedia
        for o in ex.map(lambda b: _deposito(cartella, nome, '|'.join(b), lambda: leggi(b)), blocchi): fuori.update(o)
    return fuori


def wikidata(ids, cartella):
    gia = _presenti(cartella, 'wd'); fuori = {i: gia[i] for i in ids if i in gia}; ids = sorted(set(i for i in ids if i and i not in gia))

    def leggi(b):
        q = urllib.parse.urlencode(dict(action='wbgetentities', format='json', props='claims|labels', languages='en|it|mul', ids='|'.join(b), maxlag=5)).encode()
        return {k: {'nome': (v.get('labels', {}).get('en') or v.get('labels', {}).get('mul') or v.get('labels', {}).get('it') or {}).get('value'),
                    'c': {p: [s['mainsnak']['datavalue']['value'] for s in v.get('claims', {}).get(p, []) if s.get('rank') != 'deprecated' and s['mainsnak'].get('datavalue')]
                          for p in ('P31', 'P21', 'P27', 'P1532', 'P569', 'P570', 'P19', 'P17', 'P625', 'P297', 'P298', 'P734', 'P735', 'P2043')}}
                for k, v in chiedi('https://www.wikidata.org/w/api.php', q)['entities'].items() if 'missing' not in v}

    with ThreadPoolExecutor(1) as ex:
        for o in ex.map(lambda b: _deposito(cartella, 'wd', '|'.join(b), lambda: leggi(b)), [ids[i:i + 50] for i in range(0, len(ids), 50)]): fuori.update(o)
    return fuori


def etichette(ids, cartella, lingue=('it', 'en', 'fr', 'pt', 'es', 'de')):
    """nomi nelle lingue dell'app: {q: {lingua: nome}}"""
    ids = sorted(set(i for i in ids if i)); gia = _presenti(cartella, 'nomi'); fuori = {i: gia[i] for i in ids if i in gia}; ids = [i for i in ids if i not in gia]

    def leggi(b):
        q = urllib.parse.urlencode(dict(action='wbgetentities', format='json', props='labels', languages='|'.join(lingue), ids='|'.join(b), maxlag=5)).encode()
        return {k: {l: v['labels'][l]['value'] for l in lingue if l in v.get('labels', {})} for k, v in chiedi('https://www.wikidata.org/w/api.php', q)['entities'].items() if 'missing' not in v}
    for i in range(0, len(ids), 50): b = ids[i:i + 50]; fuori.update(_deposito(cartella, 'nomi', '|'.join(b), lambda: leggi(b)))
    return fuori
