"""Valuta ogni set di gomme (stint) di gara e le mescole usate in qualifica, dal 2025.

Uso: python3 backend/scripts/analizzaStintGomme.py CACHE F1DB_JSON MESCOLE.json USCITA.json
CACHE contiene le risposte OpenF1 (<session_key>-<endpoint>.json e sessions-*.json).
Richiede numpy. Nessuna scrittura sul database.

Gara, due indici separati per stint:
- durata: 100 * giri dello stint / stint più lungo con la stessa mescola nella stessa gara
  (servono almeno tre stint di confronto);
- prestazione (degrado): perdita di tempo per giro rispetto al resto del gruppo. Un modello
  lineare separa l'effetto della singola tornata (carburante, pista) da livello e pendenza
  di ogni stint. Il degrado assoluto non è identificabile senza il carico di carburante:
  il valore è relativo alla media della gara. 50 = degrado medio, sopra 50 = meno degrado.
Qualifica: i tempi ufficiali Q1/Q2/Q3 vengono ritrovati fra i giri OpenF1, così la mescola
è quella del tempo valido; l'indice misura il distacco dalla mediana del Q1 corretta per
l'evoluzione della pista. Le lacune restano null con il motivo.
"""
import bisect, collections, datetime, json, math, pathlib, statistics, sys
import numpy as np
from analizzaEvidenzeGiri import DRY, stamp, med, finestre_neutralizzazione, finestre_bagnato, giri_percorsi, set_gomme

VERSIONE='stint-gomme-v1'
MIN_GIRI=6; MIN_AMPIEZZA=5; MIN_PILOTI_GIRO=4; MIN_CONFRONTI=3
TIPI={'SOFT':'soft','MEDIUM':'medium','HARD':'hard'}
phi=lambda z:0.5*(1+math.erf(z/math.sqrt(2)))
rnd=lambda x,n=1:None if x is None else round(float(x),n)

def giri_puliti(raw, sets, soglia_traffico=1.5):
    """Giri asciutti senza pit, neutralizzazioni, traffico ravvicinato o tempi anomali."""
    fin=finestre_neutralizzazione(raw['race_control']); bagnato=finestre_bagnato(raw['weather'])
    gap=collections.defaultdict(list)
    for x in raw['intervals']:gap[x['driver_number']].append((stamp(x['date']),x.get('interval')))
    for v in gap.values():v.sort(key=lambda x:x[0])
    tempi={d:[x[0] for x in v] for d,v in gap.items()}
    pit=collections.defaultdict(set)
    for p in raw['pit']:
        if isinstance(p.get('lap_number'),int):pit[p['driver_number']].update((p['lap_number'],p['lap_number']+1))
    out=[]
    for l in raw['laps']:
        d,n,t=l['driver_number'],l['lap_number'],l.get('lap_duration')
        if not isinstance(t,(int,float)) or t<=0 or not l.get('date_start') or n<=2 or l.get('is_pit_out_lap') or n in pit[d]:continue
        i=next((i for i,s in enumerate(sets.get(d,[])) if s['inizio']<=n<=s['fine']),None)
        if i is None:continue
        s=sets[d][i]
        if s['mescola'] not in DRY or s['eta'] is None or n==s['inizio'] and n>1 or (n==s['fine'] and i<len(sets[d])-1):continue
        a=stamp(l['date_start']);b=a+t
        if any(a<=y and b>=x for x,y in fin) or any(a<=y and b>=x for x,y in bagnato):continue
        k=bisect.bisect_right(tempi.get(d,[]),a)-1
        if k<0 or a-tempi[d][k]>10:continue
        g=gap[d][k][1]
        if isinstance(g,(int,float)) and g<soglia_traffico:continue
        out.append((d,i,n,s['eta']+n-s['inizio'],t))
    mediana=med([x[4] for x in out])
    return [x for x in out if abs(x[4]/mediana-1)<.07] if out else []

def pendenze(giri):
    """Pendenza relativa (% del tempo sul giro, per giro di età) di ogni stint con errore standard."""
    giri=list(giri)
    for _ in range(4):
        # Selezione stabile: abbastanza giri per stint e abbastanza piloti per tornata.
        while True:
            ps=collections.Counter(x[:2] for x in giri); eta=collections.defaultdict(list)
            for x in giri:eta[x[:2]].append(x[3])
            pl=collections.Counter(x[2] for x in giri)
            ok=[x for x in giri if ps[x[:2]]>=MIN_GIRI and max(eta[x[:2]])-min(eta[x[:2]])>=MIN_AMPIEZZA and pl[x[2]]>=MIN_PILOTI_GIRO]
            if len(ok)==len(giri):break
            giri=ok
        st=sorted({x[:2] for x in giri}); tl=sorted({x[2] for x in giri})
        if len(st)<4:return {}
        si={s:i for i,s in enumerate(st)}; li={n:i for i,n in enumerate(tl)}
        X=np.zeros((len(giri),2*len(st)+len(tl))); base=statistics.median(x[4] for x in giri)
        y=np.array([100*(x[4]/base-1) for x in giri])
        for r,(d,i,n,e,t) in enumerate(giri):
            j=si[(d,i)]; X[r,j]=1; X[r,len(st)+j]=e/10; X[r,2*len(st)+li[n]]=1
        P=np.linalg.pinv(X,rcond=1e-9); b=P@y; res=y-X@b
        s=1.4826*np.median(np.abs(res))+1e-9
        tieni=np.abs(res)<=3.5*s
        if tieni.all():break
        giri=[x for x,k in zip(giri,tieni) if k]
    gl=max(1,len(giri)-(2*len(st)+len(tl)-2)); s2=float(res@res)/gl
    n=np.array([sum(1 for x in giri if x[:2]==q) for q in st],float); w=n/n.sum()
    J=np.zeros((len(st),X.shape[1])); J[:,len(st):2*len(st)]=(np.eye(len(st))-w)/10
    val=J@b; V=J@P; se=np.sqrt(np.maximum(0,(V*V).sum(1))*s2)
    return {q:{'pendenza':float(val[k]),'errore':float(se[k]),'giri':int(n[k])} for k,q in enumerate(st)}

def fine_stint(i,sets,fin_giri,rossi,concluso):
    s=sets[i]
    if i==len(sets)-1:return 'arrivo' if concluso else 'ritiro'
    if s['fine'] in rossi or s['fine']+1 in rossi:return 'bandiera_rossa'
    return 'pit_neutralizzazione' if s['fine'] in fin_giri else 'pit'

def carica(cache,key,endpoint):
    p=cache/f'{key}-{endpoint}.json'; return json.loads(p.read_text()) if p.exists() else None

def main(cache,f1db,mescole,uscita):
    cache=pathlib.Path(cache); f1db=pathlib.Path(f1db); J=lambda n:json.loads((f1db/f'f1db-{n}.json').read_text())
    gare={g['id']:g for g in J('races') if g['year']>=2025}
    ris=collections.defaultdict(dict); qual=collections.defaultdict(dict); stops=collections.defaultdict(set)
    for r in J('races-race-results'):
        if r['raceId'] in gare:ris[r['raceId']][str(r['driverNumber'])]=r
    for r in J('races-qualifying-results'):
        if r['raceId'] in gare:qual[r['raceId']][str(r['driverNumber'])]=r
    for r in J('races-pit-stops'):
        if r['raceId'] in gare:stops[(r['raceId'],r['driverId'])].add(r['lap'])
    nomine={(m['year'],m['round']):m for m in mescole}
    sessioni=list({s['session_key']:s for f in sorted(cache.glob('sessions*.json')) for s in json.loads(f.read_text()) if s['year']>=2025 and not s.get('is_cancelled')}.values())
    out={'versione':VERSIONE,'fonte':'https://openf1.org/docs/','stint':[],'qualifica':[],'controlli':{},'lacune':[]}
    ctrl=collections.Counter(); grezzi=[]
    for s in sessioni:
        gara_=s['session_name']=='Race'; d0=datetime.date.fromisoformat(s['date_start'][:10])
        cand=[g for g in gare.values() if g['year']==s['year'] and (0<=(datetime.date.fromisoformat(g['date'])-d0).days<=(1 if gara_ else 2))]
        if len(cand)!=1:out['lacune'].append({'sessione':s['session_key'],'motivo':'gara F1DB non associata'});continue
        g=cand[0]; codici=nomine.get((g['year'],g['round'])); key=s['session_key']
        ends=('drivers','stints','laps','race_control','weather','intervals','pit') if gara_ else ('drivers','stints','laps')
        raw={e:carica(cache,key,e) for e in ends}
        if any(v is None for v in raw.values()):out['lacune'].append({'raceId':g['id'],'sessione':s['session_name'],'motivo':'non scaricata'});continue
        base={'raceId':g['id'],'year':g['year'],'round':g['round'],'circuitId':g['circuitId'],'sessionKey':key,
              'fonti':[f'https://api.openf1.org/v1/{e}?session_key={key}' for e in ('stints','laps')]}
        cod=lambda m:codici[TIPI[m]] if codici and m in TIPI else None
        part=(ris if gara_ else qual)[g['id']]; per_st=collections.defaultdict(list)
        for x in raw['stints']:per_st[x['driver_number']].append(x)
        ultimo=collections.defaultdict(int)
        for l in raw['laps']:ultimo[l['driver_number']]=max(ultimo[l['driver_number']],l['lap_number'])
        if not raw['laps']:
            out['lacune'].append({'raceId':g['id'],'sessione':s['session_name'],'motivo':'giri assenti nella fonte'})
            for x in raw['stints']:ultimo[x['driver_number']]=max(ultimo[x['driver_number']],x.get('lap_end') or 0)
        for num in per_st:
            if str(num) not in part:ctrl['numeri_non_associati']+=1;out['lacune'].append({'raceId':g['id'],'sessione':s['session_name'],'numero':num,'motivo':'numero vettura assente nei risultati'})
        if gara_:
            sets={}
            for num,r in part.items():
                k=int(num); giri=giri_percorsi(r,raw['laps'])
                sets[k]=set_gomme(per_st.get(k,[]),giri,{l['lap_number'] for l in raw['laps'] if l['driver_number']==k and l.get('is_pit_out_lap')}|{l+1 for l in stops[(g['id'],r['driverId'])]}) if giri else []
                if giri and (not sets[k] or sum(x['fine']-x['inizio']+1 for x in sets[k])!=giri):
                    out['lacune'].append({'raceId':g['id'],'sessione':'Race','driverId':r['driverId'],'motivo':'stint non coprono tutti i giri ufficiali','giriUfficiali':giri,'giriStint':sum(x['fine']-x['inizio']+1 for x in sets[k])})
            pend=pendenze(giri_puliti(raw,sets))
            fin=finestre_neutralizzazione(raw['race_control'],margine=0); neutri=collections.defaultdict(set)
            rossi=set(r['lap_number'] for r in raw['race_control'] if r.get('flag')=='RED' and isinstance(r.get('lap_number'),int))
            for l in raw['laps']:
                if l.get('date_start'):
                    a=stamp(l['date_start']);b=a+(l.get('lap_duration') or 90)
                    if any(a<=y and b>=x for x,y in fin):neutri[l['driver_number']].add(l['lap_number'])
            lung=collections.defaultdict(list)
            for v in sets.values():
                for x in v:
                    if x['mescola'] and x['verificato'] and not x['sosteNonSpiegate']:lung[x['mescola']].append(x['fine']-x['inizio']+1)
            for num,r in part.items():
                v=sets[int(num)]; concluso=isinstance(r.get('positionNumber'),int) and not r.get('reasonRetired')
                uff=stops[(g['id'],r['driverId'])]
                for i,x in enumerate(v):
                    n=x['fine']-x['inizio']+1; conf=lung[x['mescola']] if x['mescola'] else []
                    affidabile=x['verificato'] and not x['sosteNonSpiegate']
                    p=pend.get((int(num),i)) if affidabile else None; motivo=None
                    ctrl['stint_corretti']+=int(x['corretto']);ctrl['stint_non_verificati']+=int(not affidabile)
                    if not p:motivo=('confini dello stint non riscontrati nelle soste' if not affidabile else 'mescola non registrata' if not x['mescola'] else 'mescola da bagnato: degrado non confrontabile' if x['mescola'] not in DRY else 'giri puliti insufficienti')
                    ult=i==len(v)-1
                    if not ult:ctrl['cambi']+=1;ctrl['cambi_confermati_f1db']+=int(x['fine'] in uff or x['fine'] in rossi or x['fine']+1 in rossi)
                    grezzi.append({**base,'driverId':r['driverId'],'constructorId':r['constructorId'],'stint':i+1,'mescola':x['mescola'],'codicePirelli':cod(x['mescola']),
                        'giroInizio':x['inizio'],'giroFine':x['fine'],'giri':n,'etaIniziale':x['eta'],'giriTotaliSet':None if x['eta'] is None else x['eta']+n,
                        'identificativo':f"{cod(x['mescola']) or x['mescola'] or 'ND'}-{n}G",'fineStint':fine_stint(i,v,neutri[int(num)],rossi,concluso),
                        'overallDurata':rnd(100*n/max(conf)) if affidabile and len(conf)>=MIN_CONFRONTI else None,'verificato':affidabile,'confineCorretto':x['corretto'],'stintConfronto':len(conf),
                        'degradoRelativo':p and p['pendenza'],'errore':p and p['errore'],'giriPuliti':p['giri'] if p else 0,'motivoDegradoAssente':motivo})
        else:
            tempi={c:sorted(r[c] for r in part.values() if r.get(c)) for c in ('q1Millis','q2Millis','q3Millis')}
            rif={}
            if tempi['q1Millis']:
                m1=statistics.median(tempi['q1Millis']); rif['q1Millis']=m1
                for c in ('q2Millis','q3Millis'):
                    ev=[r[c]/r['q1Millis'] for r in part.values() if r.get(c) and r.get('q1Millis')]
                    if len(ev)>=5:rif[c]=m1*statistics.median(ev)
            for num,r in part.items():
                k=int(num); v=set_gomme(per_st.get(k,[]),ultimo[k]); per_m={}
                for x in v:
                    e=per_m.setdefault(x['mescola'],{'set':0,'giri':0,'segmenti':[]});e['set']+=1;e['giri']+=x['fine']-x['inizio']+1
                gir=[l for l in raw['laps'] if l['driver_number']==k and l.get('lap_duration')]
                for c in ('q1Millis','q2Millis','q3Millis'):
                    t=r.get(c)
                    if not t:continue
                    ctrl['tempi_quali']+=1
                    ls=[l for l in gir if abs(1000*l['lap_duration']-t)<1.5]
                    m=next((x['mescola'] for x in v if ls and x['inizio']<=ls[0]['lap_number']<=x['fine']),None)
                    # Senza il giro, l'attribuzione è certa solo se il pilota ha usato un'unica mescola.
                    if m is None and not ls and len(per_m)==1:m=next(iter(per_m))
                    if m is None:out['lacune'].append({'raceId':g['id'],'sessione':'Qualifying','driverId':r['driverId'],'motivo':f'{c[:2].upper()}: mescola del tempo ufficiale non riscontrata'});continue
                    ctrl['tempi_quali_associati']+=1
                    per_m[m]['segmenti'].append({'segmento':c[:2].upper(),'tempoMs':t,'giro':ls[0]['lap_number'] if ls else None,'distaccoPercentuale':100*(t/rif[c]-1) if c in rif else None})
                for m,e in per_m.items():
                    if m is None:continue
                    ds=[q['distaccoPercentuale'] for q in e['segmenti'] if q['distaccoPercentuale'] is not None]
                    out['qualifica'].append({**base,'driverId':r['driverId'],'constructorId':r['constructorId'],'mescola':m,'codicePirelli':cod(m),**e,
                        'migliorTempoMs':min((q['tempoMs'] for q in e['segmenti']),default=None),'distacco':statistics.mean(ds) if ds else None})
    # Scala comune a tutte le gare: varianza vera = varianza osservata meno errore di misura.
    v=np.array([x['degradoRelativo'] for x in grezzi if x['degradoRelativo'] is not None]); e=np.array([x['errore'] for x in grezzi if x['degradoRelativo'] is not None])
    tau=math.sqrt(max(1e-6,(1.4826*np.median(np.abs(v-np.median(v))))**2-float(np.median(e**2)))) if len(v) else 0
    for x in grezzi:
        if x['degradoRelativo'] is not None:
            corr=x['degradoRelativo']*tau**2/(tau**2+x['errore']**2)
            x['overallPrestazione']=rnd(100*phi(-corr/tau)); x['degradoRelativo']=rnd(x['degradoRelativo'],4); x['errore']=rnd(x['errore'],4)
        else:x['overallPrestazione']=None
    out['stint']=grezzi
    qd=[x['distacco'] for x in out['qualifica'] if x['distacco'] is not None]
    sq=1.4826*float(np.median(np.abs(np.array(qd)-np.median(qd)))) if qd else 0
    for x in out['qualifica']:
        x['overallPrestazione']=rnd(100*phi(-x['distacco']/sq)) if x['distacco'] is not None else None; x['distacco']=rnd(x['distacco'],4)
    out['scala']={'degradoTau':rnd(tau,5),'qualificaSigma':rnd(sq,5),'unita':'percentuale del tempo sul giro'}
    out['controlli']=dict(ctrl)
    pathlib.Path(uscita).write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
    n=len(grezzi); print(json.dumps({'stint':n,'conDurata':sum(x['overallDurata'] is not None for x in grezzi),'conPrestazione':len(v),'asciutti':sum(x['mescola'] in DRY for x in grezzi),
        'qualifica':len(out['qualifica']),'lacune':len(out['lacune']),'scala':out['scala'],'controlli':out['controlli']},indent=1))
if __name__=='__main__':
    m=json.loads(pathlib.Path(sys.argv[3]).read_text()); main(sys.argv[1],sys.argv[2],m,sys.argv[4])
