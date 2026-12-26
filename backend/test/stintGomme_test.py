import pathlib, sys, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'scripts'))
from analizzaEvidenzeGiri import finestre_neutralizzazione, stamp
from analizzaStintGomme import giri_percorsi, set_gomme, pendenze

def s(n,m,a,b,eta):return {'stint_number':n,'compound':m,'lap_start':a,'lap_end':b,'tyre_age_at_start':eta}
taglio=lambda xs:[(x['mescola'],x['inizio'],x['fine'],x['verificato']) for x in xs]

class SetGomme(unittest.TestCase):
    def test_scarto_sistematico_corretto_sul_giro_di_uscita(self):
        # Montreal 2026: OpenF1 anticipa di un giro rispetto alla sosta ufficiale.
        r=set_gomme([s(1,'MEDIUM',1,29,0),s(2,'HARD',30,67,0)],67,{31})
        self.assertEqual(taglio(r),[('MEDIUM',1,30,True),('HARD',31,67,True)]);self.assertTrue(r[1]['corretto'])
    def test_stesso_set_rimontato_non_diventa_un_nuovo_stint(self):
        r=set_gomme([s(1,'SOFT',1,1,0),s(2,'SOFT',2,2,1),s(3,'SOFT',3,18,2),s(4,'MEDIUM',19,40,0)],40,{2,3,19})
        self.assertEqual(taglio(r),[('SOFT',1,18,True),('MEDIUM',19,40,True)])
    def test_confine_al_primo_giro_associato_alla_sosta_spaiata(self):
        # Austin 2026, Stroll: confine registrato al giro 2, sosta ufficiale al 15.
        r=set_gomme([s(1,'MEDIUM',1,1,0),s(2,'SOFT',2,41,0),s(3,'SOFT',42,55,0)],55,{16,42})
        self.assertEqual(taglio(r),[('MEDIUM',1,15,True),('SOFT',16,41,True),('SOFT',42,55,True)])
    def test_ogni_sosta_un_set(self):
        # Sepang 2026, Verstappen: quattro set e tre soste, confini registrati in anticipo.
        r=set_gomme([s(1,'INTERMEDIATE',1,1,0),s(2,'SOFT',2,2,0),s(3,'SOFT',3,9,0),s(4,'SOFT',10,55,3)],55,{10,34,44})
        self.assertEqual(taglio(r),[('INTERMEDIATE',1,9,True),('SOFT',10,33,True),('SOFT',34,43,True),('SOFT',44,55,True)])
    def test_annuncio_del_set_successivo_ignorato(self):
        # Spa 2025, Piastri: intermedie fino alla sosta del giro 12, poi medie.
        r=set_gomme([s(1,'INTERMEDIATE',1,1,0),s(2,'MEDIUM',2,12,0),s(3,'MEDIUM',13,44,0)],44,{13})
        self.assertEqual(taglio(r),[('INTERMEDIATE',1,12,True),('MEDIUM',13,44,True)])
    def test_confine_senza_riscontro_resta_non_verificato(self):
        r=set_gomme([s(1,'SOFT',1,8,0),s(2,'MEDIUM',9,30,0),s(3,'HARD',31,55,0)],55,{31})
        self.assertFalse(r[0]['verificato']);self.assertFalse(r[1]['verificato']);self.assertTrue(r[2]['verificato'])
        self.assertEqual(sum(x['fine']-x['inizio']+1 for x in r),55)

    def test_riga_ripetuta_di_un_giro_senza_sosta(self):
        # Las Vegas 2025, Russell: dure registrate al giro 18 e di nuovo dal 19, una sola sosta.
        r=set_gomme([s(1,'MEDIUM',1,17,0),s(2,'HARD',18,18,0),s(3,'HARD',19,50,0)],50,{18})
        self.assertEqual(taglio(r),[('MEDIUM',1,17,True),('HARD',18,50,True)])
    def test_cambio_sotto_bandiera_rossa_con_set_usato(self):
        # Messico 2026, Lawson: soft nuove al giro 43, soft usate di tre giri al 45.
        r=set_gomme([s(1,'MEDIUM',1,1,0),s(2,'SOFT',2,42,3),s(3,'SOFT',43,44,0),s(4,'SOFT',45,45,3),s(5,'SOFT',46,71,4)],71,{1,12,43,45,46})
        self.assertEqual(taglio(r),[('MEDIUM',1,11,True),('SOFT',12,42,True),('SOFT',43,44,True),('SOFT',45,71,True)])
        # Monaco 2026, Alonso: stesso set, un giro non contato a ogni sospensione.
        r=set_gomme([s(1,'MEDIUM',1,2,0),s(2,'SOFT',3,57,0),s(3,'SOFT',58,58,0),s(4,'SOFT',59,64,1),s(5,'SOFT',65,66,7),s(6,'SOFT',67,67,8),s(7,'SOFT',68,78,8)],78,{4,59,60,66,68,69})
        self.assertEqual(taglio(r),[('MEDIUM',1,3,True),('SOFT',4,58,True),('SOFT',59,78,True)])
    def test_giri_degli_squalificati_dal_cronometraggio(self):
        giri=[{'driver_number':4,'lap_number':n} for n in range(1,51)]
        self.assertEqual(giri_percorsi({'driverNumber':'4','laps':None,'positionText':'DSQ'},giri),50)
        self.assertEqual(giri_percorsi({'driverNumber':'4','laps':None,'positionText':'DNF'},giri),0)
        self.assertEqual(giri_percorsi({'driverNumber':'4','laps':49,'positionText':'2'},giri),49)

class Degrado(unittest.TestCase):
    def test_recupera_le_differenze_di_degrado_note(self):
        vero={0:.02,1:.05,2:.08,3:.05,4:.05,5:.05}
        giri=[(d,0,n,n,90*(1+(.3*d+k*n-.04*n)/100)) for d,k in vero.items() for n in range(3,28)]
        r=pendenze(giri);m=sum(vero.values())/6
        for d,k in vero.items():self.assertAlmostEqual(r[(d,0)]['pendenza'],k-m,places=3)
    def test_pochi_dati_nessun_voto(self):
        self.assertEqual(pendenze([(d,0,n,n,90.) for d in range(3) for n in range(3,6)]),{})

class Neutralizzazioni(unittest.TestCase):
    def finestre(self,*ms):
        rc=[{'date':f'2026-09-06T{h}+00:00','message':m,'flag':f} for h,m,f in ms]
        t0=stamp('2026-09-06T13:00:00+00:00');return [(a-t0,b-t0) for a,b in finestre_neutralizzazione(rc)]
    def test_ripartenza_dopo_bandiera_rossa(self):
        # Monza 2026: nessuna bandiera verde e nessun "in this lap" dopo la sospensione.
        self.assertEqual(self.finestre(('13:06:49','SAFETY CAR DEPLOYED',None),('13:07:43','RED FLAG - RACE SUSPENDED',None),
            ('13:39:00','SESSION STARTED',None),('13:40:01','STANDING START',None)),[(409,2401+240)])
        # Interlagos 2023: solo SESSION STARTED.
        self.assertEqual(self.finestre(('13:03:50','SAFETY CAR DEPLOYED',None),('13:06:35','RED FLAG','RED'),('13:31:00','SESSION STARTED',None)),[(230,1860+240)])
    def test_arrivo_dietro_safety_car(self):
        self.assertEqual(self.finestre(('13:10:00','SAFETY CAR DEPLOYED',None)),[(600,float('inf'))])

if __name__=='__main__':unittest.main()
