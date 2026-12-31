"""Unisce le letture delle fonti: riconosce le stesse persone e confronta gara per gara."""
import collections, difflib, re, unicodedata

SPECIALI = str.maketrans({'ø': 'o', 'ł': 'l', 'đ': 'd', 'ß': 's', 'æ': 'a', 'ı': 'i', 'œ': 'o', 'þ': 't', 'ð': 'd'})


def norma(s):
    s = re.sub(r'\([^)]*\)', ' ', s or '').lower().translate(SPECIALI)
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9 ]', ' ', s.replace("'", ''))).strip()


def slug(s): return norma(s).replace(' ', '-')


SOPRANNOMI = {'mick': 'michael', 'mike': 'michael', 'bill': 'william', 'billy': 'william', 'bob': 'robert', 'bobby': 'robert', 'rob': 'robert', 'dick': 'richard', 'jim': 'james', 'jimmy': 'james', 'jack': 'john', 'johnny': 'john', 'ted': 'edward', 'eddie': 'edward', 'tom': 'thomas', 'tommy': 'thomas',
              'tony': 'anthony', 'dave': 'david', 'steve': 'steven', 'stephen': 'steven', 'chris': 'christopher', 'pete': 'peter', 'alex': 'alexandre', 'joe': 'joseph', 'charlie': 'charles', 'ray': 'raymond', 'reg': 'reginald', 'les': 'leslie', 'fred': 'frederick', 'freddie': 'frederick', 'ron': 'ronald', 'don': 'donald',
              'ken': 'kenneth', 'kenny': 'kenneth', 'len': 'leonard', 'phil': 'philip', 'ginger': '', 'sete': 'manuel', 'toni': 'antonio', 'nicky': 'nicholas', 'jean': 'giovanni', 'pierfrancesco': 'pier'}


def somiglia(a, b):
    """0-1: quanto due nomi (già normalizzati) indicano la stessa persona"""
    if a == b: return 1.0
    A, B = a.split(), b.split()
    if not A or not B: return 0.0
    if a.replace(' ', '') == b.replace(' ', ''): return 0.99
    if sorted(A) == sorted(B): return 0.98
    cog = difflib.SequenceMatcher(None, A[-1], B[-1]).ratio()
    if set(A) & set(B) and any(len(x) > 3 for x in set(A) & set(B)): cog = max(cog, 0.9)
    n1, n2 = A[0], B[0]; no = 1.0 if n1 == n2 or SOPRANNOMI.get(n1, n1) == SOPRANNOMI.get(n2, n2) else 0.85 if n1[0] == n2[0] and (len(n1) == 1 or len(n2) == 1) else difflib.SequenceMatcher(None, n1, n2).ratio()
    return max(0.65 * cog + 0.35 * no, difflib.SequenceMatcher(None, a, b).ratio())


class Persone:
    """registro con unione delle varianti; due voci con articoli diversi non si uniscono mai"""
    def __init__(s): s.padre = {}; s.art = {}; s.nomi = collections.defaultdict(collections.Counter); s.presenze = collections.defaultdict(set)

    def trova(s, k):
        while s.padre[k] != k: s.padre[k] = s.padre[s.padre[k]]; k = s.padre[k]
        return k

    def chiave(s, nome, articolo=None):
        k = 'a:' + articolo if articolo else 'n:' + norma(nome)
        if k not in s.padre:
            s.padre[k] = k
            if articolo: s.art[k] = articolo
        s.nomi[k][re.sub(r'\s*\([^)]*\)', '', nome).strip()] += 1
        return k

    def unisci(s, a, b):
        a, b = s.trova(a), s.trova(b)
        if a == b: return True
        if a in s.art and b in s.art and s.art[a] != s.art[b]: return False
        if s.presenze[a] & s.presenze[b]: return False  # compaiono insieme nella stessa classifica: sono due persone
        if b in s.art: a, b = b, a
        s.padre[b] = a; s.presenze[a] |= s.presenze.pop(b)
        if b in s.art: s.art[a] = s.art[b]
        return True


def accoppia(persone, A, B, soglia=0.8):
    """abbina le righe di due letture della stessa gara; ogni riga ha 'k' (chiave), 'pos', 'esito'"""
    coppie = []; ra = list(A); rb = list(B)
    def distinti(x, y): a, b = persone.trova(x['k']), persone.trova(y['k']); return a != b and (bool(persone.presenze[a] & persone.presenze[b]) or a in persone.art and b in persone.art)
    def prendi(prova):
        nonlocal ra, rb
        usati = set()
        for x in list(ra):
            m = max(((0 if distinti(x, y) else prova(x, y), i) for i, y in enumerate(rb) if i not in usati), default=(0, 0), key=lambda z: z[0])
            if m[0] > 0: usati.add(m[1]); coppie.append((x, rb[m[1]])); ra.remove(x)
        rb = [y for i, y in enumerate(rb) if i not in usati]
    n = lambda x: norma(x['nome'])
    prendi(lambda x, y: 1 if persone.trova(x['k']) == persone.trova(y['k']) else 0)
    # stesso piazzamento e nome vicino
    prendi(lambda x, y: s if x['pos'] and x['pos'] == y['pos'] and (s := somiglia(n(x), n(y))) >= 0.62 else 0)
    # nome molto vicino, anche se il piazzamento differisce
    prendi(lambda x, y: s if (s := somiglia(n(x), n(y))) >= soglia + 0.04 else 0)
    # stesso piazzamento e stessa moto, cognome simile
    prendi(lambda x, y: s if x['pos'] and x['pos'] == y['pos'] and (s := somiglia(n(x), n(y))) >= 0.5 and norma(x.get('moto') or '?').split()[:1] == norma(y.get('moto') or '!').split()[:1] else 0)
    for x, y in coppie: persone.unisci(x['k'], y['k'])
    return coppie, ra, rb
