"""#443 Twig snaps for the stalking Gouger, cut from CC0 recordings already in the repo (no synthesis).

Each snap layers a recorded wood crack (Kenney "Impact Sounds", impactWood_medium/heavy, CC0: public/audio/knock/)
played faster so it is small and dry like a stick, with the real crack it lands on in a recording of animal steps on
dry leaves (melle_teich, freesound 628400, CC0: public/audio/oro/skitter-*.ogg), so the snap sits in leaf litter.
Some are double: a branch giving under a weight cracks, then breaks. Output: public/audio/oro/twig-snap-1..4.ogg,
mono 44.1 kHz, high-passed 300 Hz (two poles; the wood layer 1.4 kHz, so it cracks rather than knocks), faded, peak -1 dBFS.
Run: python3 tools/build-twig-snaps.py   (needs ffmpeg and numpy)
"""
import subprocess, numpy as np, os, sys
SR = 44100
ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'audio')

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def speed(x, rate):   # play faster (higher and shorter), as a tape would
    n = int(len(x) / rate); return np.interp(np.arange(n) * rate, np.arange(len(x)), x).astype(np.float32)

def highpass(x, hz):
    a = np.exp(-2 * np.pi * hz / SR); y = np.zeros_like(x); px = py = 0.0
    for i, v in enumerate(x): py = a * (py + v - px); px = v; y[i] = py
    return y

def fade(x, fin=0.002, fout=0.08):
    i, o = int(fin * SR), int(fout * SR); x = x.copy()
    x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o) ** 2; return x

def cut(x, t, dur, pre=0.01):
    a = max(0, int((t - pre) * SR)); return x[a:a + int(dur * SR)]

def place(out, x, at, vol):
    a = int(at * SR); b = min(len(out), a + len(x)); out[a:b] += x[:b - a] * vol

knock = {k: load(os.path.join(ROOT, 'knock', f'knock-{k}.ogg')) for k in ['medium-0', 'medium-2', 'medium-4', 'heavy-1', 'heavy-3']}
skit = {k: load(os.path.join(ROOT, 'oro', f'skitter-{k}.ogg')) for k in [1, 2, 3]}

# (wood crack, its speed, when) ..., (leaf crack: skitter clip, crack time in it, length), total length
SNAPS = [
    ([('medium-0', 2.3, 0.0)], (3, 0.619, 0.45), 0.5),                              # one sharp stick
    ([('medium-2', 2.0, 0.0), ('medium-4', 2.6, 0.11)], (2, 1.921, 0.5), 0.6),     # cracks, then breaks
    ([('heavy-1', 2.4, 0.0)], (2, 0.574, 0.5), 0.55),                               # a thicker branch, duller
    ([('medium-4', 2.2, 0.0), ('heavy-3', 2.8, 0.07)], (1, 1.477, 0.45), 0.55),    # a quick double snap
]
for n, (woods, (sk, st, sl), total) in enumerate(SNAPS, 1):
    out = np.zeros(int(total * SR), dtype=np.float32)
    for k, rate, at in woods: place(out, fade(highpass(highpass(speed(knock[k], rate), 1400), 1400), 0.001, 0.05), at, 0.7)
    place(out, fade(cut(skit[sk], st, sl), 0.004, 0.15), 0.0, 0.9)
    out = fade(highpass(highpass(out, 300), 300), 0.002, 0.12)
    out *= 0.891 / (np.abs(out).max() + 1e-9)
    dst = os.path.join(ROOT, 'oro', f'twig-snap-{n}.ogg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', dst], input=out.tobytes(), check=True)
    print(dst, f'{len(out) / SR:.2f}s')
