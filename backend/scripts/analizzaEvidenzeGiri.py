"""Deriva indicatori descrittivi dai giri OpenF1, con filtri espliciti.
Non stima il degrado fisico: la pendenza relativa conserva limiti di
carburante, assetto e modalità di guida. Nessuna scrittura su MongoDB.
"""
import bisect, collections, hashlib, json, math, pathlib, statistics, sys
from datetime import datetime
ROOT=pathlib.Path(__file__).resolve().parents[1]
DRY={'SOFT','MEDIUM','HARD'}
VALIDE=DRY|{'INTERMEDIATE','WET'}
def stamp(s):return datetime.fromisoformat(s).timestamp()
def med(xs):return statistics.median(xs) if xs else None
def rnd(x,n=3):return round(x,n) if x is not None else None
def pendenza(xs):
 if len(xs)<10 or max(x[0] for x in xs)-min(x[0] for x in xs)<8:return None
 return med([(b[1]-a[1])/(b[0]-a[0]) for i,a in enumerate(xs) for b in xs[i+1:] if b[0]-a[0]>=5])
RIPARTENZE={'STANDING START','ROLLING START'}
def finestre_neutralizzazione(messaggi,margine=240):
 """Intervalli con bandiere gialle, rosse, SC o VSC; margine in secondi dopo la ripartenza.

 Dopo una bandiera rossa la gara riprende con STANDING/ROLLING START oppure, se manca,
 con SESSION STARTED: senza questi segnali l'intera gara resterebbe esclusa.
 """
 rs=[(stamp(r['date']),(r.get('message') or '').strip().upper(),r.get('flag')) for r in sorted(messaggi,key=lambda x:x['date'])]
 via=[t for t,m,_ in rs if m in RIPARTENZE];windows=[];deployed=None
 for t,m,flag in rs:
  if flag=='YELLOW':windows.append((t-5,t+60))
  if flag=='RED' or m.startswith('RED FLAG - ') or m=='SESSION ABORTED' or ('DEPLOYED' in m and 'SAFETY CAR' in m):
   if deployed is None:deployed=t
  if deployed is None:continue
  ripresa=(flag=='GREEN' or m=='SESSION STARTED') and not any(t<=v<=t+900 for v in via)
  if ripresa or m in RIPARTENZE or 'SAFETY CAR IN THIS LAP' in m or 'VIRTUAL SAFETY CAR ENDING' in m:
   windows.append((deployed,t+margine));deployed=None
 if deployed is not None:windows.append((deployed,float('inf')))
 return windows
def finestre_bagnato(meteo):
 """Intervalli con pioggia registrata; ogni campione vale fino a 120 s."""
 return [(stamp(r['date']),stamp(r['date'])+120) for r in meteo if r.get('rainfall')]
def analizza(sessione,raw,ids):
 laps=raw['laps']; stints=raw['stints']; pit=raw['pit'];weather=sorted(raw['weather'],key=lambda r:r['date']);wt=[stamp(r['date']) for r in weather]
 intervals=collections.defaultdict(list)
 for x in raw['intervals']:intervals[x['driver_number']].append(x)
 for seq in intervals.values():seq.sort(key=lambda x:x['date'])
 it={d:[stamp(x['date']) for x in seq] for d,seq in intervals.items()}
 windows=finestre_neutralizzazione(raw['race_control'])
 bydriver=collections.defaultdict(list);excluded=collections.defaultdict(collections.Counter)
 pits=collections.defaultdict(set)
 for p in pit:
  if isinstance(p.get('lap_number'),int):pits[p['driver_number']].update([p['lap_number']-1,p['lap_number'],p['lap_number']+1])
 stintmap=collections.defaultdict(list)
 for s in stints:stintmap[s['driver_number']].append(s)
 for l in laps:
  d=l['driver_number'];n=l['lap_number'];duration=l.get('lap_duration');ss=[s for s in stintmap[d] if isinstance(s.get('lap_start'),int) and isinstance(s.get('lap_end'),int) and s['lap_start']<=n<=s['lap_end']]
  reason=None
  if not isinstance(duration,(int,float)) or not math.isfinite(duration) or duration<=0 or not l.get('date_start'):reason='tempo_incompleto'
  elif n<=2 or l.get('is_pit_out_lap') or n in pits[d]:reason='partenza_o_pit'
  elif len(ss)!=1 or ss[0]['compound'] not in DRY:reason='mescola_non_asciutta_o_stint_ambiguo'
  if reason:excluded[d][reason]+=1;continue
  start=stamp(l['date_start']);end=start+duration
  if any(start<=b and end>=a for a,b in windows):reason='bandiere_o_neutralizzazione'
  wi=bisect.bisect_right(wt,start)-1
  if wi<0 or start-wt[wi]>120 or weather[wi].get('rainfall')!=0:reason='meteo_bagnato_o_non_verificato'
  ii=bisect.bisect_right(it.get(d,[]),start)-1
  interval=intervals[d][ii].get('interval') if ii>=0 else None
  if ii<0 or start-it[d][ii]>10:reason='traffico_non_verificato'
  elif interval is not None and (not isinstance(interval,(int,float)) or interval<1.5):reason='traffico'
  # null è previsto per il leader; il gap leader deve confermarlo.
  elif interval is None and intervals[d][ii].get('gap_to_leader') not in [None,0,0.0]:reason='traffico_non_verificato'
  if reason:excluded[d][reason]+=1;continue
  s=ss[0];age=s.get('tyre_age_at_start')
  if not isinstance(age,(int,float)) or age<0:excluded[d]['eta_non_verificata']+=1;continue
  bydriver[d].append({'giro':n,'mescola':s['compound'],'eta':age+n-s['lap_start'],'tempo':duration,'stint':s['stint_number']})
 # Confronto sulla stessa tornata, mescola e fascia di età (+/-5 giri).
 allrows=[(d,x) for d,xs in bydriver.items() for x in xs];bylap=collections.defaultdict(list)
 for d,x in allrows:bylap[x['giro']].append((d,x))
 comparable=collections.defaultdict(list)
 for d,x in allrows:
  others=[y['tempo'] for dd,y in bylap[x['giro']] if dd!=d and y['mescola']==x['mescola'] and abs(y['eta']-x['eta'])<=5]
  if len(others)<3:excluded[d]['riferimento_insufficiente']+=1;continue
  ref=med(others);delta=100*(x['tempo']/ref-1)
  if abs(delta)>12:excluded[d]['anomalia_cronometrica']+=1;continue
  comparable[d].append({**x,'deltaPercentuale':delta,'riferimentoSecondi':ref,'altriPiloti':len(others)})
 out=[]
 for driver in raw['drivers']:
  d=driver['driver_number'];xs=comparable[d];sx=collections.defaultdict(list)
  for x in xs:sx[x['stint']].append((x['eta'],x['deltaPercentuale']))
  slopes=[{'stint':s,'giriComparabili':len(v),'pendenzaPercentualePerGiro':rnd(pendenza(sorted(v)))} for s,v in sx.items() if pendenza(sorted(v)) is not None]
  full=[{'numero':s['stint_number'],'mescola':s['compound'],'giroInizio':s['lap_start'],'giroFine':s['lap_end'],'etaIniziale':s.get('tyre_age_at_start'),'giri':max(0,(s.get('lap_end') or 0)-(s.get('lap_start') or 1)+1)} for s in stintmap[d]]
  out.append({'driverId':ids.get(driver['name_acronym']),'codice':driver['name_acronym'],'numero':d,'teamOpenF1':driver['team_name'],
    'giriRegistrati':sum(1 for l in laps if l['driver_number']==d),'giriComparabili':len(xs),'giriEsclusi':dict(excluded[d]),
    'passo':{'deltaMedianoPercentuale':rnd(med([x['deltaPercentuale'] for x in xs])) if len(xs)>=8 else None,'tempoMedianoSecondi':rnd(med([x['tempo'] for x in xs])),'campione':len(xs),'overall':None},
    'gomme':{'stint':full,'stintComparabili':slopes,'pendenzaRelativaPercentualePerGiro':rnd(med([x['pendenzaPercentualePerGiro'] for x in slopes])),'campione':len(slopes),'overall':None}})
 for key,measure in [('passo','deltaMedianoPercentuale'),('gomme','pendenzaRelativaPercentualePerGiro')]:
  valid=sorted([p for p in out if p[key][measure] is not None],key=lambda p:(p[key][measure],p['driverId'] or p['codice']))
  for p in valid:
   # Pareggi: rango medio, indipendente dall'ordine alfabetico.
   rank=med([i for i,x in enumerate(valid) if x[key][measure]==p[key][measure]])
   p[key]['overall']=rnd(100*(len(valid)-1-rank)/(len(valid)-1),1) if len(valid)>1 else None
 return out

def giri_percorsi(risultato, giri):
    """Giri ufficiali; per gli squalificati, lasciati vuoti in classifica, quelli cronometrati."""
    if risultato.get('laps'):return risultato['laps']
    if risultato.get('positionText')!='DSQ':return 0
    return max((l['lap_number'] for l in giri if l['driver_number']==int(risultato['driverNumber'])),default=0)

def set_gomme(stints, ultimo_giro, uscite=None):
    """Stint di un pilota con confini allineati ai giri di uscita dai box.

    OpenF1 può anticipare i confini di un giro o assegnarli al giro 1: il giro di uscita
    (is_pit_out_lap, coincidente con le soste ufficiali) è il riferimento. Un confine senza
    riscontro resta, ma 'verificato' è falso e lo stint non riceve voti. uscite=None: qualifica.
    """
    rows=[]
    for s in sorted(stints,key=lambda s:(s['stint_number'])):
        a,b=s.get('lap_start'),s.get('lap_end')
        if not isinstance(a,int) or not isinstance(b,int) or a>ultimo_giro:continue
        eta=s.get('tyre_age_at_start')
        rows.append({'mescola':s.get('compound') if s.get('compound') in VALIDE else None,'inizio':a,'eta':eta if isinstance(eta,int) and eta>=0 else None})
    rows.sort(key=lambda r:r['inizio'])
    if not rows:return []
    rows[0]['inizio']=1 if uscite is not None else rows[0]['inizio']
    osservati=[r['inizio'] for r in rows]; conferme=[True]+[uscite is None]*(len(rows)-1); corretti=[False]*len(rows)
    if uscite is not None:
        libere=sorted(u for u in uscite if 1<u<=ultimo_giro)
        if len(libere)==len(rows)-1:
            # Ogni uscita dai box corrisponde a una riga: l'ordine determina i confini.
            for k,u in enumerate(libere,1):corretti[k]=u!=osservati[k];rows[k]['inizio']=u;conferme[k]=True
            libere=[]
        # Altrimenti lo scarto è sistematico nella sessione: prima quello che spiega più confini.
        for scarto in sorted((0,1,-1),key=lambda q:-sum(o+q in libere for o in osservati[1:])):
            for k in range(1,len(rows)):
                if not conferme[k] and osservati[k]+scarto in libere:
                    rows[k]['inizio']=osservati[k]+scarto;conferme[k]=True;corretti[k]=scarto!=0;libere.remove(osservati[k]+scarto)
        # Una sosta e un confine rimasti spaiati fra gli stessi confini certi sono lo stesso evento.
        for k in range(1,len(rows)):
            if conferme[k]:continue
            sx=max(q for q in range(k) if conferme[q]);dx=next((q for q in range(k+1,len(rows)) if conferme[q]),None)
            tra=[u for u in libere if rows[sx]['inizio']<u<(rows[dx]['inizio'] if dx else ultimo_giro+1)]
            if len(tra)==(dx or len(rows))-sx-1:
                for q,u in zip(range(sx+1,dx or len(rows)),tra):rows[q]['inizio']=u;conferme[q]=corretti[q]=True;libere.remove(u)
        # Senza passaggio ai box non c'è cambio gomme: una riga che anticipa il set successivo
        # (stessa mescola ed età) è un annuncio, e il set precedente prosegue.
        k=1
        while k<len(rows):
            if k+1<len(rows) and not conferme[k] and conferme[k+1] and (rows[k]['mescola'],rows[k]['eta'])==(rows[k+1]['mescola'],rows[k+1]['eta']):
                for v in (rows,osservati,conferme,corretti):v.pop(k)
                corretti[k]=True
            elif not conferme[k] and not libere and osservati[k]-osservati[k-1]<=1 and (rows[k]['mescola'],rows[k]['eta'])==(rows[k-1]['mescola'],rows[k-1]['eta']):
                for v in (rows,osservati,conferme,corretti):v.pop(k)
                corretti[k-1]=True      # riga ripetuta di un giro, senza sosta: stesso set
            else:k+=1
    out=[];ultima=None
    for k,r in enumerate(rows):
        fine=(rows[k+1]['inizio']-1) if k+1<len(rows) else ultimo_giro
        x={'mescola':r['mescola'],'inizio':r['inizio'],'fine':fine,'eta':r['eta'],'inizioCerto':conferme[k],'corretto':corretti[k],'osservato':osservati[k]}
        p=out[-1] if out else None
        # Stesso set rimontato: l'età cresce con i giri. Un giro in più vale solo per il set del via
        # (giro di formazione), uno in meno per il giro non contato sotto bandiera rossa.
        if p and x['mescola']==p['mescola'] and x['eta'] and ultima['eta'] is not None:
            scarto=x['eta']-(ultima['eta']+x['osservato']-ultima['osservato'])
            if scarto in (-1,0) or (scarto==1 and ultima['osservato']==1):p['fine']=fine;ultima=x;continue
        if fine>=x['inizio']:out.append(x);ultima=x
    for k,x in enumerate(out):
        x['verificato']=x['inizioCerto'] and (k+1==len(out) or out[k+1]['inizioCerto'])
        x['sosteNonSpiegate']=[u for u in (libere if uscite is not None else []) if x['inizio']<u<=x['fine']]
    return out

def stint_allineati(raw,risultati,soste):
 """Stint con confini riportati alle soste ufficiali; quelli non riscontrati restano senza mescola.

 OpenF1 può indicare un set dal giro 2 per una sosta al giro 22: mescola ed età sarebbero sbagliate
 per tutti i giri intermedi, sia del pilota sia dei confronti altrui.
 """
 out=[]
 for r in risultati:
  d=int(r['driverNumber']);st=[x for x in raw['stints'] if x['driver_number']==d];giri=giri_percorsi(r,raw['laps'])
  if not st or not giri:continue
  uscite={l['lap_number'] for l in raw['laps'] if l['driver_number']==d and l.get('is_pit_out_lap')}|{x+1 for x in soste.get(r['driverId'],[])}
  for i,x in enumerate(set_gomme(st,giri,uscite),1):
   out.append({'driver_number':d,'stint_number':i,'compound':x['mescola'] if x['verificato'] else None,'lap_start':x['inizio'],'lap_end':x['fine'],'tyre_age_at_start':x['eta']})
 return out

def main(cache,rawdir,destinazione=None):
 cache=pathlib.Path(cache);manifest=json.loads((cache/'manifest.json').read_text());rawdir=pathlib.Path(rawdir)
 rr=json.loads((rawdir/'f1db-races-race-results.json').read_text());gps=json.loads((rawdir/'f1db-races.json').read_text());drivers=json.loads((rawdir/'f1db-drivers.json').read_text());pp=json.loads((rawdir/'f1db-races-pit-stops.json').read_text());ids={d['abbreviation']:d['id'] for d in drivers if d.get('abbreviation')}
 output={'versione':'giri-comparabili-v1','acquisitoIlUTC':manifest['acquisitoIlUTC'],'fonte':'https://openf1.org/docs/','metodo':{'passo':'Mediana del delta % rispetto ad almeno 3 altri piloti nella stessa tornata e mescola, età gomme entro +/-5 giri; >=8 giri per indice. Rango medio inverso nel campione della sessione.','gomme':'Pendenza Theil-Sen del delta relativo per età, entro stint asciutto con >=10 giri comparabili e ampiezza >=8; mediana delle pendenze. Rango inverso descrittivo, non misura del degrado fisico.','filtri':['prime due tornate','pit in/out e tornate adiacenti','mescole wet/intermediate','pioggia o meteo oltre 120 s','traffico sotto 1.5 s o dato oltre 10 s','yellow +/- margine, SC/VSC/red e 240 s dopo fine','stint/età mancanti o ambigui','meno di 3 confronti','delta assoluto oltre 12%'],'stint':'Confini OpenF1 riportati ai giri di uscita dai box e alle soste ufficiali F1DB; stint non riscontrati esclusi.','limiti':'Carburante, carico, gestione, danni, doppiaggi e temperature non isolati. Traffico verificato solo all’inizio del giro. Indice descrittivo condizionato ai giri selezionati, non potenziale assoluto né previsione certa.'},'sessioni':[]}
 for m in manifest['sessioni']:
  s=m['sessione'];s['circuitId']={'americas':'austin','rodriguez':'mexico-city'}.get(s['circuitId'],s['circuitId']);g=next((g for g in gps if g['year']==s['year'] and g['circuitId']==s['circuitId']),None)
  if not g:raise ValueError('Circuito F1DB non trovato '+str(s))
  raw={}
  for endpoint,meta in m['file'].items():
   p=cache/(str(s['session_key'])+'-'+endpoint+'.json');data=p.read_bytes() if p.exists() else b'[]'
   if meta['sha256'] and hashlib.sha256(data).hexdigest()!=meta['sha256']:raise ValueError('Hash errato '+str(p))
   raw[endpoint]=json.loads(data)
  sport={r['driverId']:r['constructorId'] for r in rr if r['raceId']==g['id']}
  idsSessione={d['abbreviation']:d['id'] for d in drivers if d['id'] in sport}
  soste=collections.defaultdict(list)
  for x in pp:
   if x['raceId']==g['id'] and isinstance(x.get('lap'),int):soste[x['driverId']].append(x['lap'])
  raw['stints']=stint_allineati(raw,[r for r in rr if r['raceId']==g['id']],soste)
  ps=analizza(s,raw,idsSessione)
  for p in ps:
   if p['driverId'] not in sport:raise ValueError('Pilota/sessione non riscontrato '+str(p))
   p['constructorId']=sport[p['driverId']]
  output['sessioni'].append({'sessionKey':s['session_key'],'raceId':g['id'],'year':s['year'],'round':g['round'],'circuitId':s['circuitId'],'data':g['date'],'fonti':m['file'],'riepilogo':{'safetyCar':sum('SAFETY CAR DEPLOYED' in r['message'] and 'VIRTUAL' not in r['message'] for r in raw['race_control']),'vsc':sum('VIRTUAL SAFETY CAR DEPLOYED' in r['message'] for r in raw['race_control']),'bandiereRosse':sum(r.get('flag')=='RED' for r in raw['race_control']),'pioggiaRegistrata':any(w.get('rainfall') for w in raw['weather']),'temperaturaPistaMin':min((w['track_temperature'] for w in raw['weather'] if isinstance(w.get('track_temperature'),(int,float))),default=None),'temperaturaPistaMax':max((w['track_temperature'] for w in raw['weather'] if isinstance(w.get('track_temperature'),(int,float))),default=None)},'piloti':ps})
 dest=pathlib.Path(destinazione) if destinazione else ROOT/'data/evidenze-giri-2023-2026.json';dest.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
 print('Sessioni:',len(output['sessioni']),'piloti:',sum(len(s['piloti']) for s in output['sessioni']))
if __name__=='__main__':main(sys.argv[1],sys.argv[2],sys.argv[3] if len(sys.argv)>3 else None)
