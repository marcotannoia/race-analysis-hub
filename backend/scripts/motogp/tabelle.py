"""Lettura delle tabelle wikitext: celle con rowspan/colspan, collegamenti e bandiere."""
import re,html
def togli_modelli(t,nomi):
    """toglie i modelli indicati, anche annidati"""
    out=[];i=0
    pat=re.compile(r'\{\{\s*(?:'+nomi+r')\s*(?=[|}])',re.I)
    while True:
        m=pat.search(t,i)
        if not m: out.append(t[i:]); return ''.join(out)
        out.append(t[i:m.start()]); p=0;j=m.start()
        while j<len(t):
            if t.startswith('{{',j): p+=1;j+=2
            elif t.startswith('}}',j):
                p-=1;j+=2
                if p==0: break
            else: j+=1
        i=j
def pulisci(t):
    t=re.sub(r'<!--.*?-->','',t,flags=re.S)
    t=re.sub(r'<ref[^<>]*/\s*>','',t,flags=re.I); t=re.sub(r'<ref\b.*?</ref\s*>','',t,flags=re.S|re.I)
    t=togli_modelli(t,'efn|refn|note|ref label|cite[^|}]*|citation needed|cn|small note|notetag|dagger|double-dagger')
    t=re.sub(r'\{\{\s*(?:flag ?icon|flagicon image|flagcountry|flag|flagu|flagdeco|flagathlete)\s*\|\s*([^|{}]*)[^{}]*\}\}',lambda m:'⟦'+m[1].strip()+'⟧',t,flags=re.I)
    for _ in range(4):
        t=re.sub(r'\{\{\s*(?:nowrap|small|smaller|big|nobold|center|left|right|resize|sup|sub|tooltip|abbr|abbreviation|abbrlink|nobr|no wrap|em|strong|bold|ill|interlanguage link|lang)\s*\|(?:\s*(?:align|style)\s*=\s*"[^"{}|]*"\s*\|)?((?:\[\[[^\[\]{}]*\]\]|[^{}|])*)[^{}]*\}\}',r'\1',t,flags=re.I)
        t=re.sub(r'\{\{\s*(?:sort|hs|sortname)\s*\|([^{}|]*)\|([^{}|]*)[^{}]*\}\}',lambda m:m[2] if 'sortname' not in m[0].lower() else m[1]+' '+m[2],t,flags=re.I)
        t=re.sub(r'\{\{\s*(?:n/a|na|dunno|nil|—|ndash|mdash|snd|spaced ndash)\s*(?:\|[^{}]*)?\}\}','—',t,flags=re.I)
        t=re.sub(r'\{\{\s*convert\s*\|([^{}|]*)\|([^{}|]*)[^{}]*\}\}',r'\1 \2',t,flags=re.I)
        t=re.sub(r'\{\{\s*0+\s*(?:\|[^{}]*)?\}\}','',t)
    return t
def tabelle(t):
    """elenco di (posizione, attributi, righe) di ogni tabella, anche annidata"""
    pila=[];out=[];pos=0
    for l in t.split('\n'):
        s=l.strip(); 
        while s.startswith(':'): s=s[1:].strip()
        if s.startswith('{|'): pila.append([pos,s[2:],[]])
        elif s.startswith('|}') and not s.startswith('|}}') and pila: out.append(tuple(pila.pop()))
        elif pila: pila[-1][2].append(l)
        pos+=len(l)+1
    while pila: out.append(tuple(pila.pop()))
    return sorted(out,key=lambda x:x[0])
def _spezza(s,seps):
    out=[];p=0;a=0;i=0
    while i<len(s):
        d=s[i:i+2]
        if d in('[[','{{'): p+=1;i+=2;continue
        if d in(']]','}}'): p-=1;i+=2;continue
        if p<=0 and d in seps: out.append(s[a:i]);i+=2;a=i;continue
        i+=1
    out.append(s[a:]); return out
def _attributi(c):
    p=0;i=0
    while i<len(c):
        d=c[i:i+2]
        if d in('[[','{{'): p+=1;i+=2;continue
        if d in(']]','}}'): p-=1;i+=2;continue
        if c[i]=='|' and p<=0: return c[:i],c[i+1:]
        i+=1
    return '',c
class Cella:
    __slots__=('testa','attr','raw')
    def __init__(s,testa,attr,raw): s.testa=testa;s.attr=attr;s.raw=raw.strip()
    @property
    def link(s): return [(a.split('#')[0].strip().replace('_',' '),(b or a).strip()) for a,b in re.findall(r'\[\[(?!File:|Image:)([^\]|]+)(?:\|([^\]]*))?\]\]',s.raw)]
    @property
    def bandiera(s): m=re.search('⟦(.*?)⟧',s.raw); return m[1] if m else None
    @property
    def testo(s): return testo(s.raw)
    @property
    def colore(s): m=re.search(r'background(?:-color)?\s*:\s*#?([0-9a-zA-Z]+)',s.attr); return m[1].lower() if m else None
def testo(r):
    r=re.sub(r'\[\[(?:File|Image):[^\]]*\]\]','',r); r=re.sub(r'\[\[[^\]|]*\|([^\]]*)\]\]',r'\1',r); r=re.sub(r'\[\[([^\]]*)\]\]',r'\1',r)
    r=re.sub('⟦.*?⟧','',r); r=re.sub(r'<br\s*/?>',' ',r,flags=re.I); r=re.sub(r'<[^>]+>','',r); r=re.sub(r'\{\{[^{}]*\}\}','',r); r=re.sub(r'\[https?://\S+ ?([^\]]*)\]',r'\1',r)
    r=html.unescape(r).replace('\xa0',' '); r=re.sub(r"'{2,}",'',r); return re.sub(r'\s+',' ',r).strip()
def griglia(righe):
    """matrice di celle con le estensioni già distribuite"""
    R=[];cor=None
    def nuova():
        nonlocal cor
        if cor: R.append(cor)
        cor=[]
    cor=[]; ultima=None
    buf=[]
    for l in righe:
        s=l.strip()
        if buf and (sum(x.count('{{') for x in buf)>sum(x.count('}}') for x in buf)) : buf.append(l); continue
        buf.append(l)
        if s.startswith('|-') or s.startswith('|+') : nuova(); ultima=None; buf=[]; continue
        if s[:1] in('|','!') and not s.startswith('|}}'):
            testa=s[0]=='!'; corpo=s[1:]
            for c in _spezza(corpo,('||','!!') if testa else ('||',)):
                a,b=_attributi(c); ultima=Cella(testa,a,b); cor.append(ultima)
        elif ultima is not None: ultima.raw+='\n'+l
        buf=[]
    nuova()
    G=[];sosp={}
    for r in R:
        g=[];c=0;it=iter(r);fine=False
        while True:
            if c in sosp and sosp[c][1]>0:
                x,n=sosp[c]; g.append(x); sosp[c]=(x,n-1); c+=1; continue
            x=next(it,None)
            if x is None:
                if any(k>c and v[1]>0 for k,v in sosp.items()): g.append(Cella(False,'','')); c+=1; continue
                break
            m=re.search(r'colspan\s*=\s*"?\s*(\d+)',x.attr,re.I); cs=int(m[1]) if m else 1
            m=re.search(r'rowspan\s*=\s*"?\s*(\d+)',x.attr,re.I); rs=int(m[1]) if m else 1
            for _ in range(cs):
                g.append(x)
                if rs>1: sosp[c]=(x,rs-1)
                c+=1
        G.append(g)
    return [g for g in G if g]
