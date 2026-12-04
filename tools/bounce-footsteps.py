#!/usr/bin/env python3
"""#265 Offline 10 s bounces of the dry-floor footsteps, for the review page (docs/audio/footsteps-review/).

Each gait plays its one-shots at its in-game stride and speed (src/l01/footsteps.js: walk 1.05 m at 2.0 m/s,
sprint 1.35 m at 3.7 m/s, crouch 0.75 m at 1.0 m/s), a random file each step never the same twice running,
+-7% pitch and up to -2 dB level jitter, the gait's gain, then a tunnel reverb (a 1.4 s decaying, darkened
noise impulse response, mixed low). Also copies every one-shot next to the page.

Run: python3 tools/bounce-footsteps.py   (numpy + ffmpeg)
"""
import os
import shutil
import subprocess
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(__file__), '..')
AUDIO = os.path.join(ROOT, 'public', 'audio', 'l01')
OUT = os.path.join(ROOT, 'docs', 'audio', 'footsteps-review')
MEDIA = os.path.join(ROOT, '.ballast', 'media', os.environ.get('MEDIA_TASK', 't265'))
GAITS = {'walk': (1.05, 2.0, 0.5), 'sprint': (1.35, 3.7, 0.7), 'crouch': (0.75, 1.0, 0.8)}   # stride m, speed m/s, gain
FILES = [f'concrete-{i:02d}' for i in range(1, 6)]


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<i2').astype(np.float64) / 32768


def encode(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', path], input=pcm, check=True)


def tunnel_ir(rng, secs=1.4):
    n = int(secs * SR)
    t = np.arange(n) / SR
    spec = np.fft.rfft(rng.standard_normal(n) * np.exp(-t / 0.28))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec *= 1 / (1 + (f / 2500) ** 2)          # brick swallows the highs
    ir = np.fft.irfft(spec, n)
    return ir / np.sqrt(np.sum(ir ** 2))


def bounce(gait, rng, ir, secs=10):
    stride, speed, gain = GAITS[gait]
    clips = [decode(os.path.join(AUDIO, f'footsteps-{gait}', f + '.ogg')) for f in FILES]
    dry = np.zeros(int(secs * SR) + SR)
    t, prev = stride * 0.4 / speed, -1
    while t < secs - 0.4:
        i = int(rng.integers(len(clips)))
        if i == prev:
            i = (i + 1 + int(rng.integers(len(clips) - 1))) % len(clips)
        prev = i
        rate = 0.93 + rng.random() * 0.14
        c = clips[i]
        x = np.interp(np.arange(0, len(c) - 1, rate), np.arange(len(c)), c)     # pitch by playback rate
        at = int(t * SR)
        dry[at:at + len(x)] += x * gain * (0.8 + rng.random() * 0.2)
        t += stride / speed
    wet = np.convolve(dry, ir)[: len(dry)] * 0.18
    out = (dry + wet)[: int(secs * SR)]
    fade = int(0.05 * SR)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(MEDIA, exist_ok=True)
    rng = np.random.default_rng(2650)
    ir = tunnel_ir(rng)
    for gait in GAITS:
        for f in FILES:
            os.makedirs(os.path.join(OUT, gait), exist_ok=True)
            shutil.copy(os.path.join(AUDIO, f'footsteps-{gait}', f + '.ogg'), os.path.join(OUT, gait, f + '.ogg'))
        x = bounce(gait, rng, ir)
        p = os.path.join(OUT, f'bounce-{gait}-10s.ogg')
        encode(p, x)
        shutil.copy(p, os.path.join(MEDIA, f'bounce-{gait}-10s.ogg'))
        print('wrote', os.path.relpath(p, ROOT), f'peak {20 * np.log10(np.max(np.abs(x)) + 1e-9):.1f} dBFS')


if __name__ == '__main__':
    main()
