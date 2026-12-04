#!/usr/bin/env python3
"""#265 Procedural concrete footsteps (placeholders pending real CC0 one-shots).

Each step: a heel (short band-passed noise click plus a low thump), a softer toe tap 60-90 ms later,
and a small decaying tunnel slap. No cloth swish, no scrape: nothing is longer than ~0.35 s and every
file ends in a fade-out. Parameters vary per variation and per gait (sprint heavier and punchier,
crouch softer and quieter). Seeded, so a re-run writes the same files.

Run: python3 tools/synth-footsteps.py   (needs numpy and ffmpeg; writes public/audio/l01/footsteps-*/concrete-0N.ogg)
"""
import os
import subprocess
import wave
import tempfile
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'audio', 'l01')

GAITS = {
    # level: peak of the step; heel_hz: centre of the heel click; thump: weight of the low thump;
    # toe: toe level vs heel; slap: tunnel-slap level; length: s (impact + slap)
    'walk':   dict(folder='footsteps-walk',   n=5, level=0.70, heel_hz=(1800, 2600), thump=0.55, toe=(0.35, 0.5),  slap=0.22, length=(0.26, 0.32), toe_ms=(65, 85)),
    'sprint': dict(folder='footsteps-sprint', n=5, level=0.90, heel_hz=(1400, 2100), thump=0.85, toe=(0.45, 0.6),  slap=0.28, length=(0.24, 0.30), toe_ms=(55, 70)),
    'crouch': dict(folder='footsteps-crouch', n=5, level=0.45, heel_hz=(1100, 1600), thump=0.35, toe=(0.25, 0.4),  slap=0.15, length=(0.22, 0.28), toe_ms=(75, 95)),
}


def bandpass_noise(rng, n, lo, hi):
    """White noise band-limited in the frequency domain to [lo, hi] Hz."""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.max(np.abs(x)) + 1e-9)


def click(rng, centre, dur, decay):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return bandpass_noise(rng, n, centre * 0.5, centre * 1.8) * np.exp(-t / decay)


def thump(rng, dur, f0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 * (1 + 0.6 * np.exp(-t / 0.01))          # a short downward pitch sweep: weight landing
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.018) * (1 - np.exp(-t / 0.0008))


def slap(rng, sig, level):
    """A small tunnel slap: a few early reflections and a short decaying noise tail filtered dark."""
    out = sig.copy()
    for ms, g in ((11, 0.35), (19, 0.25), (31, 0.18), (47, 0.1)):
        d = int(ms * SR / 1000)
        out[d:] += sig[:-d] * g * level / 0.25
    n = len(sig)
    t = np.arange(n) / SR
    tail = bandpass_noise(rng, n, 200, 1800) * np.exp(-t / 0.05) * level * 0.25
    env = np.convolve(np.abs(sig), np.ones(64) / 64, 'same')
    return out + np.convolve(tail, env[:256] / (env[:256].sum() + 1e-9), 'same')


def step(rng, g):
    length = rng.uniform(*g['length'])
    n = int(length * SR)
    s = np.zeros(n)
    heel = click(rng, rng.uniform(*g['heel_hz']), 0.03, rng.uniform(0.004, 0.007))
    s[:len(heel)] += heel
    th = thump(rng, 0.09, rng.uniform(70, 110))
    s[:len(th)] += th * g['thump']
    toe_at = int(rng.uniform(*g['toe_ms']) * SR / 1000)
    toe = click(rng, rng.uniform(*g['heel_hz']) * 1.25, 0.02, rng.uniform(0.003, 0.005)) * rng.uniform(*g['toe'])
    s[toe_at:toe_at + len(toe)] += toe[: n - toe_at]
    s = slap(rng, s, g['slap'])
    fade = int(0.06 * SR)
    s[-fade:] *= np.linspace(1, 0, fade) ** 2              # fade-out: no tail past the file
    s[:16] *= np.linspace(0, 1, 16)
    return s / (np.max(np.abs(s)) + 1e-9) * g['level']


def write_ogg(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        tmp = f.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', '5', path], check=True)
    os.unlink(tmp)


def main():
    for k, (name, g) in enumerate(GAITS.items()):
        rng = np.random.default_rng(265 + k)
        folder = os.path.join(OUT, g['folder'])
        os.makedirs(folder, exist_ok=True)
        for i in range(1, g['n'] + 1):
            p = os.path.join(folder, f'concrete-{i:02d}.ogg')
            write_ogg(p, step(rng, g))
            print('wrote', os.path.relpath(p))


if __name__ == '__main__':
    main()
