#!/usr/bin/env python3
"""Real recorded footsteps for the dry-floor gaits (director, after #265: the generated steps sounded terrible).

Cuts single steps out of the CC0 field recordings already in each folder (GboxMikeFozzy "Footsteps" and
rubberduck "100 CC0 SFX #2", OpenGameArt): finds each footfall's onset in the energy envelope, keeps the
impact plus a short natural decay (no scrape: the cut ends before the next sound and fades out), and keeps
the five strongest, most distinct steps per gait as concrete-01..05.ogg. Levels: walk peaks at -5.5 dBFS with its low thump cut below ~110 Hz (#235: lighter),
sprint at -1 dBFS (heavier), crouch at -13 dBFS (softer, kept under the lighter walk). No other processing: what you hear is the recording.

Run: python3 tools/cut-footsteps.py   (numpy + ffmpeg)
"""
import os
import subprocess
import numpy as np

SR = 44100
AUDIO = os.path.join(os.path.dirname(__file__), '..', 'public', 'audio', 'l01')
GAITS = {
    'walk':   dict(sources=['concrete-a', 'concrete-b'], keep=0.26, peak_db=-5.5, gap=0.3, lowcut=110),   # #235: lighter (the director: 'a bit heavy')
    'sprint': dict(sources=['concrete-fast'],            keep=0.22, peak_db=-1.0, gap=0.2),
    'crouch': dict(sources=['concrete-soft'],            keep=0.24, peak_db=-13.0, gap=0.3),
}


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<i2').astype(np.float64) / 32768


def encode(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libvorbis', '-q:a', '6', path], input=pcm, check=True)


def onsets(x, win=0.005, rise=0.2, gap=0.12):
    """Sample indices where the short-window energy jumps past `rise` of the clip's loudest window after a quiet spell."""
    n = int(win * SR)
    env = np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))[::n]
    peak = env.max() or 1
    out, last, armed = [], -1e9, True
    for i, v in enumerate(env):
        if not armed and v < peak * 0.08:
            armed = True
        if armed and v >= peak * rise and (i - last) * win >= gap:
            out.append(i * n); last = i; armed = False
    return out


def lowcut(x, hz):
    """#235 Two passes of a one-pole high-pass at hz: takes the boot's low thump down, leaves the heel and toe."""
    a = 1 / (1 + 2 * np.pi * hz / SR)
    for _ in range(2):
        y = np.zeros_like(x); prev_x = prev_y = 0.0
        for i, v in enumerate(x):
            prev_y = a * (prev_y + v - prev_x); prev_x = v; y[i] = prev_y
        x = y
    return x


def cut(x, at, nxt, keep):
    start = max(0, at - int(0.004 * SR))
    end = min(len(x), at + int(keep * SR), (nxt - int(0.01 * SR)) if nxt else len(x))
    s = x[start:end].copy()
    s[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    fade = min(len(s) // 2, int(0.07 * SR))
    s[-fade:] *= np.linspace(1, 0, fade) ** 2
    return s


def main():
    for gait, g in GAITS.items():
        steps = []
        for src in g['sources']:
            x = decode(os.path.join(AUDIO, f'footsteps-{gait}', src + '.ogg'))
            if g.get('lowcut'): x = lowcut(x, g['lowcut'])
            on = onsets(x, gap=g['gap'])   # heel and toe stay one step (the gaps #211 used)
            for k, at in enumerate(on):
                s = cut(x, at, on[k + 1] if k + 1 < len(on) else None, g['keep'])
                if len(s) < int(0.1 * SR):
                    continue
                steps.append((np.max(np.abs(s)), src, at / SR, s))
        # strongest steps first; skip near-duplicates (same source within 0.05 s)
        steps.sort(key=lambda t: -t[0])
        chosen = []
        for st in steps:
            if all(not (st[1] == c[1] and abs(st[2] - c[2]) < 0.05) for c in chosen):
                chosen.append(st)
            if len(chosen) == 5:
                break
        target = 10 ** (g['peak_db'] / 20)
        for i, (pk, src, t, s) in enumerate(chosen, 1):
            p = os.path.join(AUDIO, f'footsteps-{gait}', f'concrete-{i:02d}.ogg')
            encode(p, s / pk * target)
            print(f'{gait} concrete-{i:02d}: {src} at {t:.2f} s, {len(s) / SR:.2f} s long')
        if len(chosen) < 5:
            print(f'WARNING {gait}: only {len(chosen)} steps found')


if __name__ == '__main__':
    main()
