#!/usr/bin/env python3
"""Build the clean dry-floor footsteps (#265): 5 single steps per gait from Kenney's CC0 concrete steps.

Usage: python3 -I tools/build-footsteps-l01.py <dir with concrete1.ogg .. concrete5.ogg>
Sources: raw.githubusercontent.com/sh-ayu/Footfall/main/resource_packs/FootfallSounds/sounds/footfall/concrete/concreteN.ogg
(Kenney "Impact Sounds" 1.0, CC0, already mono and trimmed to the heel-and-toe impact).
Each output = the impact + a short baked tunnel slap (two low-passed reflections at ~37/74 ms),
cut to ~0.32 s, peak -1 dBFS (crouch then -10 dB), Ogg Vorbis q4, mono 44.1 kHz.
  walk   : as recorded
  sprint : ~2 semitones lower, +5 dB low shelf, tighter (heavier, not scrapier)
  crouch : low-passed at 2.2 kHz, 6 ms fade-in, -10 dB (soft)
"""
import os, re, subprocess, sys

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'l01')
GAITS = {
    'walk':   ('footsteps-walk',   'step',   'anull', 0.0, (37, 74, -13, -19)),
    'sprint': ('footsteps-sprint', 'heavy',  'asetrate=44100*0.89,aresample=44100,lowshelf=f=160:g=5,highshelf=f=5000:g=-3', 0.0, (33, 66, -12, -18)),
    'crouch': ('footsteps-crouch', 'soft',   'lowpass=f=2200,afade=t=in:d=0.006', -10.0, (40, 80, -15, -21)),
}

def peak_db(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    return float(re.search(r'max_volume: (-?[\d.]+) dB', r.stderr).group(1))

for gait, (cue, stem, shape, trim, (d1, d2, g1, g2)) in GAITS.items():
    os.makedirs(os.path.join(OUT, cue), exist_ok=True)
    for i in range(1, 6):
        src = os.path.join(SRC, f'concrete{i}.ogg')
        out = os.path.join(OUT, cue, f'{stem}-{i}.ogg')
        tmp = out + '.tmp.wav'
        fc = (f'[0:a]aformat=sample_rates=44100:channel_layouts=mono,{shape},apad=pad_dur=0.4,atrim=0:0.4,asplit=3[a][b][c];'
              f'[b]adelay={d1},lowpass=f=1800,volume={g1}dB[b1];[c]adelay={d2},lowpass=f=1100,volume={g2}dB[c1];'
              f'[a][b1][c1]amix=inputs=3:normalize=0,atrim=0:0.32,afade=t=out:st=0.2:d=0.12[o]')
        subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-filter_complex', fc, '-map', '[o]', tmp], check=True)
        gain = -1.0 - peak_db(tmp) + trim
        subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-af', f'volume={gain:.2f}dB',
                        '-ac', '1', '-ar', '44100', '-c:a', 'libvorbis', '-q:a', '4', out], check=True)
        os.remove(tmp)
        print(cue, os.path.basename(out), f'{gain:+.1f} dB')
