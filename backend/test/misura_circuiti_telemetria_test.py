"""Conteggio delle curve dalla telemetria. Uso: python3 test/misura_circuiti_telemetria_test.py"""
import pathlib
import sys
import unittest

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
from misuraCircuitiTelemetria import conta_curve  # noqa: E402


def conta(tratti):
    curvatura = np.concatenate([np.full(n, k) for n, k, _ in tratti])
    velocita = np.concatenate([np.full(n, float(v)) for n, _, v in tratti])
    return conta_curve(curvatura, velocita, np.abs(curvatura) * (velocita / 3.6) ** 2 / 9.81)


class ContaCurve(unittest.TestCase):
    def test_soglia_di_velocita(self):
        self.assertEqual(conta([(20, 0, 300), (10, .02, 120), (20, 0, 300), (15, .005, 250), (20, 0, 300)]), (1, 1))

    def test_chicane_conta_due_curve(self):
        self.assertEqual(conta([(20, 0, 300), (8, .02, 120), (8, -.02, 120), (20, 0, 300)]), (2, 0))

    def test_piega_leggera_non_conta(self):
        self.assertEqual(conta([(20, 0, 300), (10, .0005, 300), (20, 0, 300)]), (0, 0))


if __name__ == "__main__":
    unittest.main()
