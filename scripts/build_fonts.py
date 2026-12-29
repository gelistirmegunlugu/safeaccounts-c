"""Yerel font paketini üretir. Kullanım: python build_fonts.py <node_modules> <çıktı klasörü>
Kaynaklar @fontsource paketleri (SIL OFL 1.1). 'SA' adlı aileler değiştirilmiş türevlerdir."""
import sys, os, math, tempfile
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen
nm, out = sys.argv[1:3]; tmp = tempfile.mkdtemp()
def rename(f, fam):
    for r in list(f['name'].names):
        if r.nameID in (1, 3, 4, 16): f['name'].setName(fam, r.nameID, r.platformID, r.platEncID, r.langID)
        if r.nameID == 6: f['name'].setName(fam.replace(' ', ''), 6, r.platformID, r.platEncID, r.langID)
def load(pkg, stem, axes=None):
    parts = []
    for i, s in enumerate(('latin', 'latin-ext')):
        f = TTFont(f'{nm}/{pkg}/files/{stem.replace("@", s)}'); f.flavor = None
        if axes: f = instantiateVariableFont(f, axes)
        for t in ('STAT', 'meta', 'DSIG', 'MVAR', 'HVAR', 'avar'):
            if t in f: del f[t]
        p = f'{tmp}/{i}.ttf'; f.save(p); parts.append(p)
    return Merger().merge(parts)
def contours(rec):
    cur = []
    for op, a in rec:
        cur.append((op, a))
        if op in ('closePath', 'endPath'): yield cur; cur = []
def round_dots(f):
    gs = f.getGlyphSet(); cmap = f.getBestCmap(); n = 0
    capH = f['OS/2'].sCapHeight or 1434
    for ch in 'İÜÖÄËÏiüöj.!?:;,':
        if ord(ch) not in cmap or ch in ',;': continue
        g = cmap[ord(ch)]; rec = DecomposingRecordingPen(gs); gs[g].draw(rec); pen = TTGlyphPen(None); hit = False
        for c in contours(rec.value):
            bp = BoundsPen(None)
            for op, a in c: getattr(bp, op)(*a)
            x0, y0, x1, y1 = bp.bounds; w, h = x1 - x0, y1 - y0
            if len(c) <= 6 and h < capH * .33 and w < capH * .4:
                r = max(w, h) / 2 * 1.07
                cx = (x0 + x1) / 2
                if y0 > capH * .8:  # büyük harf aksanı: nokta harfe yaklaşır
                    r = capH * (.088 if ch == 'İ' else .078)
                    cy = capH * (.925 if ch == 'İ' else 1.03) + r
                else: cy = y0 + r
                k = 8
                on = lambda t: (cx + r * math.cos(t), cy + r * math.sin(t))
                R = r / math.cos(math.pi / k)
                pen.moveTo(on(0))
                for i in range(k):
                    a = -(2 * math.pi) * (i + .5) / k; b = -(2 * math.pi) * (i + 1) / k
                    pen.qCurveTo((cx + R * math.cos(a), cy + R * math.sin(a)), on(b))
                pen.closePath(); hit = True
            else:
                if ch == 'İ': c = [(op, tuple((x, y - capH * .10 if y > capH * .9 else y) for x, y in a)) for op, a in c]
                for op, a in c: getattr(pen, op)(*a)
        if hit:
            f['glyf'][g] = pen.glyph(); f['glyf'][g].recalcBounds(f['glyf']); f['hmtx'][g] = (f['hmtx'][g][0], f['glyf'][g].xMin); n += 1
    print('yuvarlak noktali glif', n)
def save(f, name):
    f.flavor = 'woff2'; f.save(f'{out}/{name}.woff2')
    miss = [c for c in 'İıĞğÜüŞşÇçÖö0123456789.,!/•₺' if ord(c) not in f.getBestCmap()]; print(name, 'eksik:', miss)
for pkg, w, name in (('anton', 400, 'anton'), ('barlow-condensed', 800, 'barlow-condensed-800'), ('oswald', 700, 'oswald-700'), ('archivo-black', 400, 'archivo-black'), ('fira-sans-condensed', 900, 'fira-sans-condensed-900'), ('fira-sans-condensed', 700, 'fira-sans-condensed-700'), ('sofia-sans-extra-condensed', 900, 'sofia-sans-extra-condensed-900'), ('barlow-condensed', 600, 'barlow-condensed-600')):
    try: save(load(f'@fontsource/{pkg}', f'{pkg}-@-{w}-normal.woff2'), name)
    except Exception as e: print('HATA', name, repr(e))
f = load('@fontsource/anton', 'anton-@-400-normal.woff2'); round_dots(f); rename(f, 'SA Vurgu'); save(f, 'sa-vurgu')
for wd in (75, 88, 100):
    f = load('@fontsource-variable/mona-sans', 'mona-sans-@-wdth-normal.woff2', {'wdth': wd, 'wght': 900}); rename(f, f'SA Grotesk {wd}'); save(f, f'sa-grotesk-{wd}')
