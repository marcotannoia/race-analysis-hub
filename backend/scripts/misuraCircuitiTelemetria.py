"""Misura ogni circuito con lo stesso metodo dalla telemetria di qualifica OpenF1.

Per la stagione 2026 usa i due giri migliori di piloti diversi; Sakhir e Jeddah, senza GP
nel 2026, e le piste con qualifica 2026 bagnata usano il 2025 riportato al livello 2026 con lo scarto medio delle piste comuni.
Uso: python3 backend/scripts/misuraCircuitiTelemetria.py --cache CARTELLA [--uscita FILE]
La cartella conserva le risposte OpenF1: una seconda esecuzione non riscarica nulla.
"""
import argparse
import datetime as dt
import json
import pathlib
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[1]
API = 'https://api.openf1.org/v1/'
CIRCUITI = {
    'Melbourne': 'melbourne', 'Shanghai': 'shanghai', 'Suzuka': 'suzuka', 'Sakhir': 'bahrain', 'Jeddah': 'jeddah',
    'Miami': 'miami', 'Montreal': 'montreal', 'Monte Carlo': 'monaco', 'Catalunya': 'catalunya', 'Spielberg': 'spielberg',
    'Silverstone': 'silverstone', 'Spa-Francorchamps': 'spa-francorchamps', 'Hungaroring': 'hungaroring',
    'Zandvoort': 'zandvoort', 'Monza': 'monza', 'Madring': 'madring', 'Baku': 'baku', 'Kuala Lumpur': 'sepang',
    'Singapore': 'marina-bay', 'Austin': 'austin', 'Mexico City': 'mexico-city', 'Interlagos': 'interlagos',
    'Las Vegas': 'las-vegas', 'Lusail': 'lusail', 'Yas Marina Circuit': 'yas-marina'}
GIRI = {2026: 2, 2025: 1}
# Rapporto di velocità media 2026/2025 fuori da questi limiti: una delle due qualifiche era bagnata.
RAPPORTO_ASCIUTTO = (.93, 1.01)
PASSO_S = .1
PASSO_M = 10.


class Fonte:
    """Client OpenF1 con cache su disco e massimo 30 richieste al minuto."""

    def __init__(self, cartella):
        self.cartella = cartella
        self.ultima = 0.

    def leggi(self, risorsa, query):
        file = self.cartella / (risorsa + '_' + ''.join(c if c.isalnum() else '_' for c in query) + '.json')
        if file.exists():
            return json.loads(file.read_text())
        for _ in range(6):
            time.sleep(max(0, 2.05 - (time.time() - self.ultima)))
            self.ultima = time.time()
            try:
                richiesta = urllib.request.Request(API + risorsa + '?' + query, headers={'User-Agent': 'circuit-metrics/1.0'})
                dati = json.load(urllib.request.urlopen(richiesta, timeout=60))
                break
            except urllib.error.HTTPError as errore:
                if errore.code == 404:
                    dati = []
                    break
                time.sleep(6)
            except (urllib.error.URLError, TimeoutError):
                time.sleep(3)
        else:
            raise RuntimeError(f'OpenF1 non risponde: {risorsa}?{query}')
        file.write_text(json.dumps(dati))
        return dati


def istante(riga):
    return dt.datetime.fromisoformat(riga['date']).timestamp()


def media_mobile(x, n):
    return np.convolve(np.pad(x, n // 2, mode='edge'), np.ones(n) / n, 'valid')[:len(x)]


def tratto_massimo(maschera, passi):
    """Lunghezza del tratto continuo più lungo, contando anche quello a cavallo del traguardo."""
    migliore = corrente = 0.
    for i in range(2 * len(maschera)):
        j = i % len(maschera)
        corrente = corrente + passi[j] if maschera[j] else 0.
        migliore = max(migliore, corrente)
    return min(migliore, float(passi.sum()))


def frenate(velocita, tempi):
    """Numero di frenate oltre 80 km/h ed energia specifica dissipata (J/kg)."""
    attiva = np.gradient(velocita / 3.6, tempi) < -6
    energia, forti, i = 0., 0, 0
    while i < len(attiva):
        if not attiva[i]:
            i += 1
            continue
        j = i
        while j + 1 < len(attiva) and (attiva[j + 1] or (j + 3 < len(attiva) and attiva[j + 3])):
            j += 1
        prima, dopo = velocita[i], velocita[j]
        forti += prima - dopo >= 80
        energia += max(0, (prima / 3.6) ** 2 - (dopo / 3.6) ** 2) / 2
        i = j + 1
    return forti, energia


def conta_curve(curvatura, velocita, g):
    """Curve oltre 1 g e 10 gradi: (lente e medie sotto 210 km/h, veloci)."""
    forza, verso = np.abs(curvatura), np.sign(curvatura)
    lente_medie = veloci = i = 0
    while i < len(g):
        if g[i] <= 1:
            i += 1
            continue
        j = i
        while j + 1 < len(g) and g[j + 1] > 1 and verso[j + 1] == verso[i]:
            j += 1
        tratto = forza[i:j + 1]
        if np.degrees(tratto.sum() * PASSO_M) >= 10:
            picchi = [k for k in range(len(tratto)) if tratto[k] == tratto[max(0, k - 4):k + 5].max()]
            corde = picchi[:1]
            for k in picchi[1:]:
                # Due corde distinte solo se tra l'una e l'altra lo sterzo si riapre.
                if tratto[corde[-1]:k + 1].min() < .6 * min(tratto[corde[-1]], tratto[k]):
                    corde.append(k)
            for k in corde:
                if velocita[i + k] < 210:
                    lente_medie += 1
                else:
                    veloci += 1
        i = j + 1
    return lente_medie, veloci


def misura(telemetria, posizioni):
    auto = sorted({r['date']: r for r in telemetria if r.get('speed') is not None}.values(), key=istante)
    if len(auto) < 150:
        return None
    t = np.array([istante(r) for r in auto])
    tempi = np.arange(t[0], t[-1], PASSO_S)
    v = media_mobile(np.interp(tempi, t, [r['speed'] for r in auto]), 3)
    gas = np.interp(tempi, t, [r.get('throttle') or 0 for r in auto])
    passi = v / 3.6 * PASSO_S
    giro = passi.sum()
    pieno = gas >= 95
    forti, energia = frenate(v, tempi)
    esito = {'lunghezzaKm': giro / 1000, 'velocitaMediaKmh': giro / (tempi[-1] - tempi[0]) * 3.6,
             'velocitaMassimaKmh': max(r['speed'] for r in auto), 'velocitaMinimaKmh': v.min(),
             'pienoGasPercentuale': 100 * passi[pieno].sum() / giro, 'trattoPienoGasM': tratto_massimo(pieno, passi),
             'frenateForti': forti, 'energiaFrenata': energia / giro}
    punti = sorted({r['date']: r for r in posizioni if r.get('x') is not None}.values(), key=istante)
    if len(punti) < 150 or not any(r['x'] for r in punti):
        return esito
    tp = np.array([istante(r) for r in punti])
    # OpenF1 esprime le coordinate in decimetri.
    x, y = (media_mobile(np.interp(tempi, tp, [r[k] / 10 for r in punti]), 7) for k in 'xy')
    z = np.array([r['z'] / 10 for r in punti])
    percorso = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    griglia = np.arange(0, percorso[-1], PASSO_M)
    gx, gy = (media_mobile(np.interp(griglia, percorso, k), 5) for k in (x, y))
    dx, dy = np.gradient(gx, PASSO_M), np.gradient(gy, PASSO_M)
    curvatura = (dx * np.gradient(dy, PASSO_M) - dy * np.gradient(dx, PASSO_M)) / np.maximum((dx ** 2 + dy ** 2) ** 1.5, 1e-6)
    vg = np.interp(griglia, percorso, v)
    g = np.clip(np.abs(curvatura) * (vg / 3.6) ** 2 / 9.81, 0, 6.5)
    durata = PASSO_M / (vg / 3.6)
    curva = g > 1
    quota = lambda m: 100 * durata[curva & m].sum() / durata.sum()
    lente_medie, veloci = conta_curve(curvatura, vg, g)
    versi = [s for s in np.sign(curvatura) * (np.abs(curvatura) > 1 / 400) if s]
    esito.update(curveLenteMedie=lente_medie, curveVeloci=veloci, tempoCurveLente=quota(vg < 130), tempoCurveMedie=quota((vg >= 130) & (vg < 210)),
                 tempoCurveVeloci=quota(vg >= 210), velocitaCurveKmh=(vg * durata)[curva].sum() / durata[curva].sum(),
                 gLateraleMedio=(g * durata).sum() / durata.sum(), dislivelloM=np.percentile(z, 99) - np.percentile(z, 1),
                 cambiDirezionePerKm=sum(a != b for a, b in zip(versi, versi[1:])) / (giro / 1000))
    return esito


def sessione(fonte, s, quanti):
    chiave = s['session_key']
    migliori = {}
    for giro in fonte.leggi('laps', f'session_key={chiave}'):
        if giro.get('lap_duration') and giro.get('date_start') and not giro.get('is_pit_out_lap'):
            n = giro['driver_number']
            if n not in migliori or giro['lap_duration'] < migliori[n]['lap_duration']:
                migliori[n] = giro
    misure = []
    for giro in sorted(migliori.values(), key=lambda r: r['lap_duration']):
        inizio = dt.datetime.fromisoformat(giro['date_start'])
        fine = inizio + dt.timedelta(seconds=giro['lap_duration'] + .4)
        inizio -= dt.timedelta(seconds=.4)
        query = (f"session_key={chiave}&driver_number={giro['driver_number']}"
                 f"&date>{inizio.isoformat().replace('+00:00', '')}&date<{fine.isoformat().replace('+00:00', '')}")
        esito = misura(fonte.leggi('car_data', query), fonte.leggi('location', query))
        if esito:
            misure.append(esito)
        if len(misure) == quanti:
            break
    if not misure:
        return None
    return {k: float(np.mean([m[k] for m in misure if k in m])) for k in {k for m in misure for k in m}}


def main():
    argomenti = argparse.ArgumentParser(description=__doc__)
    argomenti.add_argument('--cache', type=pathlib.Path, required=True)
    argomenti.add_argument('--uscita', type=pathlib.Path, default=ROOT / 'data/telemetria-circuiti-2026.json')
    opzioni = argomenti.parse_args()
    opzioni.cache.mkdir(parents=True, exist_ok=True)
    fonte = Fonte(opzioni.cache)
    valori = {2026: {}, 2025: {}}
    chiavi = {}
    for anno, quanti in GIRI.items():
        for s in fonte.leggi('sessions', f'year={anno}&session_name=Qualifying'):
            circuito = CIRCUITI.get(s['circuit_short_name'])
            if circuito and not s.get('is_cancelled'):
                esito = sessione(fonte, s, quanti)
                if esito:
                    valori[anno][circuito] = esito
                    chiavi[(anno, circuito)] = s['session_key']
    bagnate = []
    for c in [c for c in valori[2026] if c in valori[2025]]:
        rapporto = valori[2026][c]['velocitaMediaKmh'] / valori[2025][c]['velocitaMediaKmh']
        if not RAPPORTO_ASCIUTTO[0] <= rapporto <= RAPPORTO_ASCIUTTO[1]:
            anno = 2026 if rapporto < 1 else 2025
            del valori[anno][c]
            bagnate.append(f'{c} {anno}')
    comuni = [c for c in valori[2026] if c in valori[2025]]
    # La vettura 2026 è più lenta in curva: lo scarto evita di scambiare la macchina per la pista.
    scarto = {k: float(np.mean([valori[2026][c][k] - valori[2025][c][k] for c in comuni if k in valori[2025][c]]))
              for k in valori[2026][comuni[0]]}
    stabilita = {}
    for k in scarto:
        coppie = np.array([(valori[2025][c][k], valori[2026][c][k]) for c in comuni if k in valori[2025][c]])
        stabilita[k] = round(float(np.corrcoef(coppie.T)[0, 1]), 3)
    circuiti = {}
    for c, m in valori[2026].items():
        circuiti[c] = {'stagione': 2026, 'sessionKey': chiavi[(2026, c)], 'misure': {k: round(v, 4) for k, v in m.items()}}
    for c, m in valori[2025].items():
        if c not in circuiti:
            circuiti[c] = {'stagione': 2025, 'sessionKey': chiavi[(2025, c)], 'riportatoAl2026': True,
                           'misure': {k: round(v + scarto[k], 4) for k, v in m.items()}}
    opzioni.uscita.write_text(json.dumps({
        'versione': 'telemetria-circuiti-v1', 'fonte': 'https://openf1.org/docs/',
        'acquisitoIlUTC': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
        'correlazione2025_2026': stabilita, 'sessioniBagnateEscluse': bagnate, 'circuiti': dict(sorted(circuiti.items()))}, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(circuiti)} circuiti in {opzioni.uscita}')


if __name__ == '__main__':
    main()
