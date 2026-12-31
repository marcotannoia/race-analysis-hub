"""Regole della classe regina anno per anno: punteggi, classe, cilindrata."""
SEI = [8, 6, 4, 3, 2, 1]
DIECI = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1]
QUINDICI_88 = [20, 17, 15, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
DIECI_92 = [20, 15, 12, 10, 8, 6, 4, 3, 2, 1]
ATTUALE = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
SPRINT = [12, 9, 7, 6, 5, 4, 3, 2, 1]


def punti_gara(anno):
    if anno == 1949: return [10, 8, 7, 6, 5]
    if anno <= 1968: return SEI
    if anno <= 1987: return DIECI
    if anno <= 1991: return QUINDICI_88
    if anno == 1992: return DIECI_92
    return ATTUALE


def regole(anno):
    r = dict(anno=anno, classe='500cc' if anno <= 2001 else 'MotoGP', punti=punti_gara(anno), punti_sprint=SPRINT if anno >= 2023 else None,
             giro_veloce=1 if anno == 1949 else 0, cilindrata=500 if anno <= 2001 else 990 if anno <= 2006 else 800 if anno <= 2011 else 1000 if anno <= 2026 else 850)
    return r
