#!/usr/bin/env python3
"""Pair the two Tangerine Onsen masters with the outlined Nunito wordmark.
Run from the project root with fonttools installed, then run export_icons.py.
"""
import re
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

BRAND = Path('docs/assets/brand')
SRC = BRAND / 'src'
APP = Path('src/renderer/src/assets/images')
INK, PAPER = '#242424', '#fffdf8'
CREAM = '#fff7e5'
TILE = (SRC / 'tools/squircle.txt').read_text().strip()


def mark(small=False, rim=None):
    # Both hand-drawn sources share a 100-unit viewBox. Keep inline copies
    # self-contained so the splash renders before the Vue bundle loads.
    source = SRC / ('capybara-small.svg' if small else 'capybara.svg')
    body = source.read_text().split('>', 1)[1].rsplit('</svg>', 1)[0]
    if rim:
        # Only the outer silhouette needs a keyline on dark surfaces.
        body = body.replace('<path ', f'<path stroke="{rim}" stroke-width="26" '
                            'stroke-linejoin="round" paint-order="stroke" ', 1)
    return re.sub(r'<!--.*?-->|\n\s*', '', body)


def svg(body, w=100, h=100):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>\n'


def badge(small=False):
    # Leave room along the rounded corners for the ends of the ripple.
    return f'<g transform="translate(7 7) scale(.86)">{mark(small)}</g>'


def icon(small=False, shadow=False):
    layer = ''
    if shadow:
        layer = ('<defs><filter id="blur"><feGaussianBlur stdDeviation="12"/></filter>'
                 f'<path id="tile" d="{TILE}"/></defs>'
                 '<use class="tile-shadow" href="#tile" transform="translate(0 10)" opacity=".2" filter="url(#blur)"/>')
    return svg(layer + f'<path fill="{CREAM}" stroke="#e8ddc7" stroke-width="2" d="{TILE}"/>'
               f'<g transform="translate(100 100) scale(8.24)">{badge(small)}</g>', 1024, 1024)


def outline():
    font = instantiateVariableFont(TTFont(SRC / 'fonts/Nunito.ttf'), {'wght': 800})
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v, 2)))
    x, scale = 0, 92 / font['head'].unitsPerEm
    for ch in 'Capydown':
        glyph = glyphs[cmap[ord(ch)]]
        glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, 82)))
        x += glyph.width * scale - 2
    return pen.getCommands(), round(x + 4)


def main():
    d, width = outline()
    (SRC / 'capybara-flat.svg').write_text(svg(mark()))
    for suffix, fg in [('light', INK), ('dark', PAPER), ('app', 'currentColor')]:
        filename = '' if suffix == 'light' else '-dark'
        symbol = mark(rim=fg if suffix != 'light' else None)
        art = svg(symbol)
        word = f'<path fill="{fg}" d="{d}"/>'
        lockup = svg(symbol + f'<g transform="translate(114)">{word}</g>', width+114, 108)
        if suffix == 'app':
            (APP / 'logo-lockup.svg').write_text(lockup)
            (APP / 'logo-mark.svg').write_text(art)
            (SRC / 'capy-glyph.svg').write_text(art)
            continue
        (BRAND / f'logo-mark{filename}.svg').write_text(art)
        (BRAND / f'capybara-art{filename}.svg').write_text(art)
        (BRAND / f'logo-wordmark-{suffix}.svg').write_text(svg(word, width, 108))
        (BRAND / f'logo-lockup-{suffix}.svg').write_text(lockup)
        tile = f'<rect x=".5" y=".5" width="99" height="99" rx="26" fill="{CREAM}" stroke="#e8ddc7"/>{badge()}'
        (BRAND / f'logo-lockup-icon-{suffix}.svg').write_text(svg(tile + f'<g transform="translate(117)">{word}</g>', width+117, 108))
    for name, small, shadow in [('', False, True), ('-small', True, False), ('-flat', False, False)]:
        (SRC / f'app-icon{name}.svg').write_text(icon(small, shadow))
    # Inline the same outline at boot. There is no extra network or font load.
    page = Path('src/renderer/index.html')
    text = page.read_text()
    start = text.index('<div class="lb-splash-lockup">')
    end = text.index('</div>', start)
    page.write_text(text[:start] + '<div class="lb-splash-lockup">' +
                    (APP / 'logo-lockup.svg').read_text().strip() + text[end:])


if __name__ == '__main__':
    main()
