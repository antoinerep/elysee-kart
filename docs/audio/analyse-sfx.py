#!/usr/bin/env python3
"""
Analyse objective des rendus SFX (WAV 16 bits stéréo) — usage :
    python3 -I docs/audio/analyse-sfx.py docs/audio/sfx-avant [docs/audio/sfx-apres]
Colonnes :
  crête / RMS (dBFS, RMS sur la partie active > crête − 40 dB), écrêt. = échantillons ≥ 0,99,
  clic = pire saut entre deux échantillons rapporté au niveau local (×, > 8 ≈ discontinuité audible),
  2–5k = part d'énergie entre 2 et 5 kHz (zone la plus agressive pour l'oreille),
  >8k = part au-dessus de 8 kHz (aliasing / bruit blanc cru), centroïde spectral (Hz),
  durée = temps entre le premier et le dernier échantillon à moins de 40 dB sous la crête.
"""
import sys
import wave
import os
import numpy as np


def load(path):
    with wave.open(path, 'rb') as w:
        n = w.getnframes()
        sr = w.getframerate()
        ch = w.getnchannels()
        x = np.frombuffer(w.readframes(n), dtype='<i2').astype(np.float64) / 32768.0
    x = x.reshape(-1, ch).mean(axis=1) if ch > 1 else x
    return x, sr


def metrics(x, sr):
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if peak < 1e-6:
        return None
    thr = peak * 0.01
    active = np.nonzero(np.abs(x) > thr)[0]
    a, b = int(active[0]), int(active[-1])
    seg = x[a:b + 1]
    rms = float(np.sqrt(np.mean(seg ** 2)))
    clip = int(np.sum(np.abs(x) >= 0.99))
    # Clic : saut d'échantillon rapporté au RMS local (fenêtre 5 ms) + plancher.
    d = np.abs(np.diff(x))
    win = max(1, int(sr * 0.005))
    loc = np.sqrt(np.convolve(x ** 2, np.ones(win) / win, mode='same'))[1:]
    click = float(np.max(d / (loc + peak * 0.02)))
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) ** 2
    f = np.fft.rfftfreq(len(seg), 1 / sr)
    tot = float(np.sum(spec)) + 1e-20
    harsh = float(np.sum(spec[(f >= 2000) & (f < 5000)]) / tot)
    hi = float(np.sum(spec[f >= 8000]) / tot)
    cent = float(np.sum(f * spec) / tot)
    return {
        'peak': 20 * np.log10(peak), 'rms': 20 * np.log10(rms + 1e-12), 'clip': clip, 'click': click,
        'harsh': harsh, 'hi': hi, 'cent': cent, 'dur': (b - a) / sr,
    }


def table(folder):
    rows = {}
    for name in sorted(os.listdir(folder)):
        if not name.endswith('.wav'):
            continue
        x, sr = load(os.path.join(folder, name))
        m = metrics(x, sr)
        if m:
            rows[name[:-4]] = m
    return rows


def fmt(m):
    return (f"{m['peak']:6.1f} {m['rms']:6.1f} {m['clip']:5d} {m['click']:5.1f} {100 * m['harsh']:5.1f}% "
            f"{100 * m['hi']:5.1f}% {m['cent']:6.0f} {m['dur']:5.2f}")


def main():
    folders = sys.argv[1:] or ['docs/audio/sfx-avant']
    tabs = [table(f) for f in folders]
    head = ' crête    RMS écrêt  clic  2–5k   >8k  centr. durée'
    print(f"{'effet':26s}" + ' | '.join([head] * len(tabs)))
    names = sorted(set().union(*[t.keys() for t in tabs]))
    for n in names:
        cells = [fmt(t[n]) if n in t else ' ' * len(head) for t in tabs]
        print(f'{n:26s}' + ' | '.join(cells))


if __name__ == '__main__':
    main()
