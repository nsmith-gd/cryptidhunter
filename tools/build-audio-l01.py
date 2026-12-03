#!/usr/bin/env python3
"""Build the Level 1 listening-page candidate clips (#183) from downloaded CC0 sources.

Usage: python3 -I tools/build-audio-l01.py <download-dir> [cue ...]   (cues: build only those)
Writes public/audio/l01/<cue>/<file>.ogg (mono, 44.1 kHz, Ogg Vorbis q4, levelled,
short fades). All shaping for distance, echo and gain happens at playback in gyms/audio-l01.html.
The download dir holds the unmodified OpenGameArt files (see each folder's CREDITS.md).
"""
import json, os, subprocess, sys, tempfile

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'audio', 'l01')
B = 'x-sfx_100_v2/sfx100v2_'
C1, C2 = 'x-80-CC0-creature-SFX_0/', 'x-80-CC0-creature-sfx-2/'

# (cue, out name, kind, recipe). kind: 'shot' (peak -1 dBFS) or 'bed' (mean -24 dB).
# recipe: {'src': file, 'ss': start, 't': length} or {'seq': [files], 'gap': seconds between onsets, 'n': steps}
# or {'mix': [(file, at)]}; optional 'gain' (dB) and 'af' (an ffmpeg filter run on the result before levelling:
# #267 pitches the creature pack down and low-passes it so nothing in it reads as a word).
CLIPS = [
    ('footsteps-walk', 'concrete-a', 'shot', {'seq': ['03-footstep.ogg', '04-footstep.ogg', '05-footstep.ogg', '06-footstep.ogg'], 'gap': 0.55, 'n': 8}),
    ('footsteps-walk', 'concrete-b', 'shot', {'seq': [B + 'footstep_01.ogg', B + 'footstep_02.ogg'], 'gap': 0.55, 'n': 8}),
    ('dread-layer', 'drone-deep', 'bed', {'src': 'deep_rumble.ogg', 'ss': 5, 't': 20}),
    ('dread-layer', 'drone-horror', 'bed', {'src': 'ambient_horror_0.ogg', 'ss': 0, 't': 20}),
    ('dread-layer', 'grain-dark', 'bed', {'src': 'x-dark_ambiences/dark_ambiences/ambience-1.wav', 'ss': 0, 't': 4.6}),
    ('room-tone', 'dungeon', 'bed', {'src': 'dungeon_ambient_1_0.ogg', 'ss': 0, 't': 20}),
    ('room-tone', 'hollow-a', 'bed', {'src': B + 'loop_ambient_01.ogg', 'ss': 0, 't': 10}),
    ('room-tone', 'hollow-b', 'bed', {'src': 'x-sfx_loops/ambient_01.ogg', 'ss': 0, 't': 8.2}),
    ('retreat-chitter', 'chitter-scuttle-a', 'shot', {'mix': [(C1 + 'bug_02.ogg', 0), ('x-scrapes/scrape-3.ogg', 0.35)]}),
    ('retreat-chitter', 'chitter-scuttle-b', 'shot', {'mix': [(C2 + 'bug_07.ogg', 0), (C2 + 'bug_05.ogg', 0.4), ('x-scrapes/scrape-6.ogg', 0.7)]}),
    ('retreat-chitter', 'chitter-only', 'shot', {'src': C1 + 'bug_04.ogg', 'ss': 0, 't': 0.5}),
    ('wheel-reveal', 'breath-creak', 'shot', {'mix': [(C1 + 'breath.ogg', 0), ('x-100-CC0-wood-metal-SFX/metal_open_01.ogg', 0.8), (C2 + 'bug_09.ogg', 2.1)]}),
    ('wheel-reveal', 'ghost-breath', 'shot', {'src': 'ghostbreath.flac', 'ss': 0, 't': 3.4}),
    ('collapse', 'cave-in', 'shot', {'src': 'cave_in_-_starninjas_0.ogg', 'ss': 0, 't': 4.2}),
    ('collapse', 'rumble-long', 'shot', {'src': 'rumble.wav', 'ss': 0, 't': 7, 'gain': -3}),
    ('collapse', 'low-rumbling', 'shot', {'src': 'low-rumbling-176033.mp3', 'ss': 0, 't': 7, 'gain': -7}),
    ('footsteps-wet', 'wading-a', 'shot', {'seq': [B + 'footstep_wet_01.ogg', B + 'footstep_wet_02.ogg', B + 'footstep_wet_03.ogg'], 'gap': 0.7, 'n': 6}),
    ('footsteps-wet', 'splashes', 'shot', {'seq': ['x-water-splash-slime-sfx/splash_02.ogg', 'x-water-splash-slime-sfx/splash_03.ogg'], 'gap': 0.8, 'n': 5}),
    ('edge-of-light', 'scrapes-a', 'shot', {'mix': [('x-scrapes/scrape-1.ogg', 0), ('x-scrapes/scrape-5.ogg', 1.6)]}),
    ('edge-of-light', 'scrapes-b', 'shot', {'mix': [('x-scrapes/scrape-7.ogg', 0), ('x-scrapes/scrape-2.ogg', 1.9)]}),
    ('drips', 'basement-drips', 'bed', {'src': 'atmosbasement.mp3_.flac', 'ss': 0, 't': 15}),
    ('grate', 'traffic', 'bed', {'src': 'gatve Varniu_2.ogg', 'ss': 10, 't': 15}),
    ('grate', 'highway', 'bed', {'src': B + 'loop_highway.ogg', 'ss': 0, 't': 15}),
    ('grate', 'wind', 'bed', {'src': 'wind background noise 2.wav', 'ss': 5, 't': 15}),
    ('steam', 'hiss-a', 'bed', {'src': 'x-steam_hisses/steam hisses - Marker #2.wav', 'ss': 0, 't': 1.84}),
    ('steam', 'hiss-b', 'bed', {'src': 'x-steam_hisses/steam hisses - Marker #4.wav', 'ss': 0, 't': 1.84}),
    ('steam', 'air', 'bed', {'src': B + 'air_01.ogg', 'ss': 0, 't': 2.6}),
    ('culvert-water', 'flow-a', 'bed', {'src': B + 'loop_water_02.ogg', 'ss': 0, 't': 8.7}),
    ('culvert-water', 'flow-b', 'bed', {'src': 'x-water-splash-slime-sfx/loop_water_02.ogg', 'ss': 0, 't': 7}),
    ('culvert-water', 'flowing', 'bed', {'src': 'x-sfx_loops/water_flowing.ogg', 'ss': 0, 't': 1.88}),
    ('notices', 'intake', 'shot', {'src': C2 + 'breath_02.ogg', 'ss': 0, 't': 0.36}),
    ('notices', 'sniff', 'shot', {'src': C1 + 'nose.ogg', 'ss': 0, 't': 0.35}),
    ('flinch', 'hiss-spit', 'shot', {'src': C1 + 'spit_02.ogg', 'ss': 0, 't': 0.69}),
    ('flinch', 'hiss-air', 'shot', {'src': B + 'air_02.ogg', 'ss': 0, 't': 1.1}),
    ('footsteps-crouch', 'concrete-soft', 'shot', {'seq': ['01-footstep_0.ogg', '02-footstep.ogg'], 'gap': 0.85, 'n': 6, 'gain': -10}),
    ('footsteps-sprint', 'concrete-fast', 'shot', {'seq': ['03-footstep.ogg', '04-footstep.ogg', '05-footstep.ogg', '06-footstep.ogg'], 'gap': 0.32, 'n': 12, 'gain': 3}),
    ('exit-shaft', 'draught', 'bed', {'src': 'wind background noise 2.wav', 'ss': 25, 't': 12}),
    ('exit-shaft', 'air-street', 'bed', {'mix': [(B + 'loop_ambient_04.ogg', 0), (B + 'air_01.ogg', 3)]}),
    ('pump-room', 'pump', 'bed', {'src': 'x-sfx_loops/pump_01.ogg', 'ss': 0, 't': 3.1}),
    ('pump-room', 'machine-hum', 'bed', {'src': B + 'loop_machine_01.ogg', 'ss': 0, 't': 7.5}),
    ('gone', 'far-scrape', 'shot', {'src': 'x-scrapes/scrape-8.ogg', 'ss': 0, 't': 1.49}),
    ('footsteps-stair', 'hollow-treads', 'shot', {'seq': [B + 'footstep_wood_02.ogg', B + 'footstep_wood_04.ogg'], 'gap': 0.5, 'n': 6}),
    ('ladder', 'rungs', 'shot', {'seq': ['x-100-CC0-wood-metal-SFX/metal_hit_01.ogg', 'x-100-CC0-wood-metal-SFX/metal_hit_02.ogg'], 'gap': 0.6, 'n': 6, 'gain': -4}),
    # #267 Creature presence: where it is, heard down the tunnels. One breath (in, out) per clip; the game spaces them.
    ('presence', 'breath-slow', 'shot', {'mix': [(C1 + 'breath.ogg', 0), (C2 + 'breath_02.ogg', 1.5)], 'af': 'asetrate=44100*0.62,aresample=44100,atempo=0.85,lowpass=f=2600,aecho=0.6:0.4:60:0.25'}),
    ('presence', 'breath-deep', 'shot', {'mix': [(C1 + 'snore.ogg', 0), (C1 + 'breath.ogg', 1.3)], 'af': 'asetrate=44100*0.55,aresample=44100,lowpass=f=2000,aecho=0.6:0.4:60:0.25'}),
    ('presence', 'exhale-wet', 'shot', {'mix': [(C2 + 'breath_02.ogg', 0), (C2 + 'slime_03.ogg', 0.15)], 'af': 'asetrate=44100*0.5,aresample=44100,atempo=0.8,lowpass=f=2200'}),
    ('presence', 'murmur', 'shot', {'mix': [(C2 + 'human_02.ogg', 0), (C2 + 'human_04.ogg', 0.9)], 'af': 'asetrate=44100*0.6,aresample=44100,atempo=0.8,lowpass=f=900,aecho=0.7:0.5:80|140:0.3|0.2'}),
    ('presence', 'hum', 'shot', {'mix': [(C1 + 'ooh.ogg', 0), (C2 + 'snore_02.ogg', 0.5)], 'af': 'asetrate=44100*0.58,aresample=44100,lowpass=f=800,aecho=0.7:0.5:80|140:0.3|0.2'}),
    ('presence', 'shuffle', 'shot', {'mix': [('x-scrapes/scrape-4.ogg', 0), ('x-scrapes/scrape-6.ogg', 0.7)], 'af': 'asetrate=44100*0.8,aresample=44100,lowpass=f=1600', 'gain': -4}),
    ('presence', 'shuffle-b', 'shot', {'mix': [('x-scrapes/scrape-2.ogg', 0), ('x-scrapes/scrape-3.ogg', 0.9)], 'af': 'asetrate=44100*0.8,aresample=44100,lowpass=f=1400', 'gain': -4}),
]

def run(args):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args], check=True)

def build(cue, name, kind, r):
    d = os.path.join(OUT, cue); os.makedirs(d, exist_ok=True)
    out = os.path.join(d, name + '.ogg')
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, 'raw.wav')
        if 'src' in r:
            run(['-ss', str(r['ss']), '-t', str(r['t']), '-i', os.path.join(SRC, r['src']), '-ac', '1', '-ar', '44100', raw])
        else:
            parts = r['mix'] if 'mix' in r else [(r['seq'][k % len(r['seq'])], k * r['gap']) for k in range(r['n'])]
            ins, flt = [], []
            for k, (f, at) in enumerate(parts):
                ins += ['-i', os.path.join(SRC, f)]
                flt.append(f'[{k}:a]aformat=sample_rates=44100:channel_layouts=mono,adelay={int(at * 1000)}[a{k}]')
            flt.append(''.join(f'[a{k}]' for k in range(len(parts))) + f'amix=inputs={len(parts)}:normalize=0[m]')
            run([*ins, '-filter_complex', ';'.join(flt), '-map', '[m]', '-ac', '1', raw])
        if 'af' in r:
            shaped = os.path.join(tmp, 'shaped.wav')
            run(['-i', raw, '-af', r['af'], '-ac', '1', '-ar', '44100', shaped]); raw = shaped
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw], capture_output=True, text=True).stdout)
        fade = min(0.05 if kind == 'shot' else 0.4, dur / 4)
        # Level by measurement (loudnorm is unreliable on sub-3 s clips): one-shots peak at -1 dBFS,
        # beds sit at a -24 dB mean (never peaking over -1). Then the recipe's own gain (crouch is softer).
        vd = subprocess.run(['ffmpeg', '-hide_banner', '-i', raw, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
        mean = float(vd.split('mean_volume:')[1].split()[0]); peak = float(vd.split('max_volume:')[1].split()[0])
        lvl = (-1 - peak) if kind == 'shot' else min(-24 - mean, -1 - peak)
        g = lvl + r.get('gain', 0)
        af = f'volume={g:.2f}dB,afade=t=in:d={fade / 4},afade=t=out:st={max(0, dur - fade)}:d={fade}'
        run(['-i', raw, '-af', af, '-ar', '44100', '-ac', '1', '-c:a', 'libvorbis', '-q:a', '4', out])
    return out

only = set(sys.argv[2:])
made = [build(*c) for c in CLIPS if not only or c[0] in only]
print(json.dumps([os.path.relpath(m, OUT) for m in made]))
