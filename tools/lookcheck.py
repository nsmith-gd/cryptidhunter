#!/usr/bin/env python3
"""Look check (#180): measure a capture against look bible v1 and print JSON.

  python3 tools/lookcheck.py <capture.png> [--ref <reference image>] [--scale N] [--day] [--out report.json]

Reports palette coverage (share of pixels within Delta-E 20 of a bible colour), value spread (dark,
mid and light shares, darkest and brightest), mean saturation, outline darkness (how dark the darker
side of strong edges is, where painted outlines apply), and each automatable bible check with
pass/fail. --scale is the integer upscale of the capture (auto-detected when omitted). --ref measures
a reference the same way and adds the differences. --day uses the daytime/dusk value rules.
Not automated (judged by eye in the look-dev scene): banded gradients along a line, creature face legibility.
"""
import argparse, json, sys
import numpy as np
from PIL import Image

PALETTE = {
 'nightFloor': '#0c0b1e', 'ultramarineShadow': '#141a40', 'nightSkyLow': '#0d1a4a', 'nightSkyHorizon': '#1f3590',
 'violetAmbient': '#2a1a6a', 'moonShaft': '#5a5ab0', 'coldFill': '#8090d0', 'fluorescentWhite': '#d8e4ff', 'starBlue': '#5aa0ff',
 'duskEmber': '#e07050', 'duskPink': '#e080a0', 'sodiumDark': '#8a6010', 'sodiumMid': '#c89a20', 'practicalWarm': '#f0b040',
 'warmHot': '#fff2c0', 'eyeshineAmber': '#ffb020', 'signalRed': '#7a2018', 'bloodDark': '#4a0e14', 'brickRust': '#6a2a1a',
 'umberShadow': '#3a2a1a', 'beigePainted': '#c8a888', 'lavenderAppliance': '#b0a8e0', 'concreteCold': '#8a88a8', 'swampMoss': '#8a8a40',
 'dryReed': '#c8a868', 'birchBark': '#e0dcd0', 'swampWater': '#8a8a78', 'furDark': '#3a2814', 'furMid': '#6a4a28', 'furTip': '#a07a48',
 'cryptidFacePale': '#d0b098', 'cryptidFaceCrease': '#5a3a2a'}

def hex_rgb(h): return [int(h[i:i + 2], 16) for i in (1, 3, 5)]

def to_lab(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

def detect_scale(a):
    for n in (4, 3, 2):
        h, w = (a.shape[0] // n) * n, (a.shape[1] // n) * n
        b = a[:h, :w].reshape(h // n, n, w // n, n, 3)
        if (b == b[:, :1, :, :1]).all(axis=(1, 3, 4)).mean() > 0.95: return n
    return 1

def measure(img, scale=None, day=False, grid_checks=True):
    a = np.asarray(img.convert('RGB')).astype(np.int32)
    rgb = a.reshape(-1, 3).astype(np.float64)
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    mx, mn = rgb.max(1), rgb.min(1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    hue = np.zeros(len(rgb)); r, g, b = rgb.T; d = np.maximum(mx - mn, 1e-9)
    hue = np.where(mx == r, (60 * ((g - b) / d)) % 360, np.where(mx == g, 60 * ((b - r) / d) + 120, 60 * ((r - g) / d) + 240))
    # Palette coverage (CIE76 Delta-E <= 20), on a sample for speed.
    idx = np.random.default_rng(0).choice(len(rgb), size=min(len(rgb), 200000), replace=False)
    lab = to_lab(rgb[idx]); pal = to_lab(np.array([hex_rgb(h) for h in PALETTE.values()], dtype=np.float64))
    de = np.sqrt(((lab[:, None, :] - pal[None, :, :]) ** 2).sum(-1))
    nearest = de.argmin(1); covered = de.min(1) <= 20
    names = list(PALETTE)
    top = sorted(((names[i], float((nearest[covered] == i).mean())) for i in set(nearest[covered].tolist())), key=lambda x: -x[1])[:6] if covered.any() else []
    warm = (de[:, names.index('sodiumMid')] <= 20) | (de[:, names.index('practicalWarm')] <= 20)
    dark, mid, light = (lum < 64).mean(), ((lum >= 64) & (lum <= 191)).mean(), (lum > 191).mean()
    dark_px = rgb[lum < 64]
    cool = float(((dark_px[:, 2] > dark_px[:, 0]) & (dark_px[:, 2] > dark_px[:, 1])).mean()) if len(dark_px) else 1.0
    # Outline darkness: at strong luminance edges, the darker side's luminance (median).
    L = lum.reshape(a.shape[:2]); gx = np.abs(np.diff(L, axis=1))[:-1, :]; gy = np.abs(np.diff(L, axis=0))[:, :-1]
    edge = np.hypot(gx, gy); thr = np.percentile(edge, 97)
    darker = np.minimum(L[:-1, :-1], np.minimum(L[:-1, 1:], L[1:, :-1]))
    outline = float(np.median(darker[edge >= max(thr, 24)])) if (edge >= max(thr, 24)).any() else None
    emitter = mn >= 230
    accent = ((sat > 0.7) & (mx / 255 > 0.5) & ~emitter).mean()
    lin = np.where(rgb / 255 <= 0.04045, rgb / 255 / 12.92, ((rgb / 255 + 0.055) / 1.055) ** 2.4) @ np.array([0.2126, 0.7152, 0.0722])
    med = float(np.median(lum)); pool = ((lin >= max(float(np.median(lin)) * 6, 0.02)) & ~emitter).mean()   # 6:1 in linear light
    out = {
        'size': [int(a.shape[1]), int(a.shape[0])],
        'palette_coverage': round(float(covered.mean()), 3), 'palette_top': [[n, round(s, 3)] for n, s in top],
        'values': {'dark_share': round(float(dark), 3), 'mid_share': round(float(mid), 3), 'light_share': round(float(light), 3),
                   'darkest': '#%02x%02x%02x' % tuple(int(x) for x in rgb[lum.argmin()]), 'brightest': '#%02x%02x%02x' % tuple(int(x) for x in rgb[lum.argmax()]),
                   'median_luminance': round(med, 1)},
        'mean_saturation': round(float(sat.mean()), 3),
        'outline_darkness': None if outline is None else round(outline, 1),
    }
    checks = {}
    checks['darkness_floor'] = {'pass': bool((mx >= 12).all() and (rgb[:, 2] >= 30).all()), 'below_floor_share': round(float(((mx < 12) | (rgb[:, 2] < 30)).mean()), 4),
                                'pure_black': int(((rgb == 0).all(1)).sum())}
    white_share = float((mn >= 240).mean())
    checks['no_pure_white'] = {'pass': bool(((rgb == 255).all(1)).sum() == 0 and white_share <= 0.01), 'pure_white': int(((rgb == 255).all(1)).sum()), 'near_white_share': round(white_share, 4)}
    if day:
        checks['day_values'] = {'pass': bool(0.30 <= dark <= 0.45), 'dark_share': round(float(dark), 3), 'want': '0.30-0.45'}
    else:
        checks['night_values'] = {'pass': bool(0.60 <= dark <= 0.75 and light <= 0.08), 'dark_share': round(float(dark), 3), 'light_share': round(float(light), 3), 'want': 'dark 0.60-0.75, light <= 0.08'}
        checks['cool_shadows'] = {'pass': bool(cool >= 0.80), 'share': round(cool, 3), 'want': '>= 0.80 of dark pixels blue-dominant'}
        cold = float(((hue >= 220) & (hue <= 270) & (sat > 0.15)).mean())
        checks['warm_cold_presence'] = {'pass': bool(warm.mean() >= 0.02 and cold >= 0.30), 'warm_share': round(float(warm.mean()), 3), 'cold_share': round(cold, 3), 'want': 'warm >= 0.02, cold >= 0.30'}
    checks['saturated_accent_budget'] = {'pass': bool(accent <= 0.06), 'share': round(float(accent), 3), 'want': '<= 0.06'}
    checks['focal_pool'] = {'pass': bool(0.05 <= pool <= 0.20), 'share': round(float(pool), 3), 'want': '0.05-0.20 of the frame at >= 6:1 linear contrast to the median (emitters excluded)'}
    if grid_checks:
        n = scale or detect_scale(a)
        h, w = (a.shape[0] // n) * n, (a.shape[1] // n) * n
        blocks = a[:h, :w].reshape(h // n, n, w // n, n, 3)
        single = float((blocks == blocks[:, :1, :, :1]).all(axis=(1, 3, 4)).mean())
        low = blocks[:, 0, :, 0]
        q = np.minimum(low % 8, 8 - low % 8)
        checks['pixel_grid'] = {'pass': bool(single >= 0.99), 'scale': n, 'single_colour_blocks': round(single, 4), 'want': '>= 0.99'}
        checks['quantisation'] = {'pass': bool((q <= 1).mean() >= 0.99), 'on_grid_share': round(float((q <= 1).mean()), 4), 'want': 'channels multiples of 8 (+-1)'}
    out['checks'] = checks
    out['pass_count'] = f"{sum(c['pass'] for c in checks.values())}/{len(checks)}"
    return out

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('capture'); ap.add_argument('--ref'); ap.add_argument('--scale', type=int); ap.add_argument('--day', action='store_true'); ap.add_argument('--out')
    a = ap.parse_args()
    res = {'capture': a.capture, **measure(Image.open(a.capture), a.scale, a.day)}
    if a.ref:
        ref = measure(Image.open(a.ref), None, a.day, grid_checks=False)
        res['reference'] = {'file': a.ref, **{k: ref[k] for k in ('palette_coverage', 'values', 'mean_saturation', 'outline_darkness')}}
        res['vs_reference'] = {
            'palette_coverage': round(res['palette_coverage'] - ref['palette_coverage'], 3),
            'dark_share': round(res['values']['dark_share'] - ref['values']['dark_share'], 3),
            'mid_share': round(res['values']['mid_share'] - ref['values']['mid_share'], 3),
            'light_share': round(res['values']['light_share'] - ref['values']['light_share'], 3),
            'mean_saturation': round(res['mean_saturation'] - ref['mean_saturation'], 3)}
    text = json.dumps(res, indent=2)
    if a.out: open(a.out, 'w').write(text)
    print(text)

if __name__ == '__main__':
    main()
