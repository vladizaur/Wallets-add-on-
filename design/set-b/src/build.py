"""Builds the WALLET stage-1 card mockups (design/*.png).

Each Apple mockup is drawn only from parts an Apple Wallet storeCard can
render: logo image, logoText, headerFields, strip image (stamps drawn in),
primaryFields, secondaryFields + auxiliaryFields, barcode (+ altText), and the
three pass colours (backgroundColor, foregroundColor, labelColor). Field text
is SF Pro (Wallet's own font); monospace only appears inside images.

Run:  python3 design/src/build.py   (needs `segno` and Google Chrome)
"""
import os
import shutil
import subprocess
import tempfile

import segno

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
MONO = "'SFMono', Menlo, monospace"

# ---------------------------------------------------------------- helpers


def qr_svg(data):
    q = segno.make(data, error="m")
    m = q.matrix
    n = len(m)
    rects = "".join(
        f'<rect x="{x}" y="{y}" width="1.02" height="1.02"/>'
        for y, row in enumerate(m)
        for x, v in enumerate(row)
        if v
    )
    return f'<svg viewBox="0 0 {n} {n}" shape-rendering="crispEdges" fill="#000">{rects}</svg>'


def chip(x, y, text="PLACEHOLDER PHOTO", dark=False):
    bg = "rgba(0,0,0,.55)" if not dark else "rgba(255,255,255,.75)"
    fg = "#fff" if not dark else "#111"
    w = len(text) * 4.3 + 8
    return (
        f'<rect x="{x - w}" y="{y}" width="{w}" height="11" rx="5.5" fill="{bg}"/>'
        f'<text x="{x - w / 2}" y="{y + 7.8}" font-family="{MONO}" font-size="6.6" '
        f'fill="{fg}" text-anchor="middle" letter-spacing=".3">{text}</text>'
    )


def dots(n, filled, y, color, r=7.5, x0=None, x1=None, empty_stroke=None):
    x0 = 40 if x0 is None else x0
    x1 = 335 if x1 is None else x1
    step = (x1 - x0) / (n - 1)
    out = []
    for i in range(n):
        cx = x0 + i * step
        if i < filled:
            out.append(f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{color}"/>')
        else:
            out.append(
                f'<circle cx="{cx}" cy="{y}" r="{r - 0.9}" fill="none" '
                f'stroke="{empty_stroke or color}" stroke-width="1.8"/>'
            )
    return "".join(out)


# ------------------------------------------------- placeholder illustrations


def matcha_bowl(cx, cy, r, foam=True):
    return f"""
    <circle cx="{cx + 3}" cy="{cy + 5}" r="{r}" fill="rgba(60,40,10,.18)"/>
    <circle cx="{cx}" cy="{cy}" r="{r}" fill="#F6F2E7"/>
    <circle cx="{cx}" cy="{cy}" r="{r * .80}" fill="url(#matchaLiquid)"/>
    {f'<path d="M{cx - r * .45},{cy - r * .1} q{r * .25},-{r * .3} {r * .5},0 t{r * .45},0" stroke="#B9D47A" stroke-width="{r * .07}" fill="none" stroke-linecap="round" opacity=".8"/>'
     f'<path d="M{cx - r * .35},{cy + r * .25} q{r * .2},-{r * .2} {r * .4},0 t{r * .35},0" stroke="#B9D47A" stroke-width="{r * .06}" fill="none" stroke-linecap="round" opacity=".7"/>' if foam else ''}
    """


def whisk(x, y, s=1.0, rot=-18):
    tines = "".join(
        f'<line x1="0" y1="0" x2="{-34 * s}" y2="{(i - 5) * 2.1 * s}" stroke="#D9C08E" stroke-width="{0.9 * s}"/>'
        for i in range(11)
    )
    return f"""<g transform="translate({x},{y}) rotate({rot})">
      <rect x="0" y="{-3.2 * s}" width="{46 * s}" height="{6.4 * s}" rx="{3 * s}" fill="#C9A86A"/>
      <rect x="{30 * s}" y="{-3.2 * s}" width="{4 * s}" height="{6.4 * s}" fill="#A9864A"/>
      {tines}</g>"""


def leaf(x, y, s=1.0, rot=0, fill="#6E9A3A", stroke=None, dash=None):
    st = f'stroke="{stroke}" stroke-width="1.6"' if stroke else ""
    da = f'stroke-dasharray="{dash}"' if dash else ""
    vein = (
        f'<path d="M0,{9 * s} L0,{-8 * s}" stroke="{"#F3EEDC" if not stroke else stroke}" stroke-width="{0.9}" opacity=".8"/>'
    )
    return (
        f'<g transform="translate({x},{y}) rotate({rot})">'
        f'<path d="M0,{-10 * s} C{8 * s},{-5 * s} {8 * s},{6 * s} 0,{10 * s} C{-8 * s},{6 * s} {-8 * s},{-5 * s} 0,{-10 * s} Z" fill="{fill}" {st} {da}/>'
        f"{vein}</g>"
    )


def burger(cx, base, s=1.0):
    """Side view burger, bottom of bun at y=base."""
    w = 62 * s
    sesame = "".join(
        f'<ellipse cx="{cx + dx * s}" cy="{base - 50 * s + dy * s}" rx="{2.2 * s}" ry="{1.2 * s}" fill="#FFF1C9" transform="rotate({rot} {cx + dx * s} {base - 50 * s + dy * s})"/>'
        for dx, dy, rot in [(-18, 4, -20), (-6, -2, 10), (8, 1, -10), (19, 6, 25), (-26, 11, -35), (27, 13, 30), (1, 8, 0)]
    )
    return f"""
    <ellipse cx="{cx}" cy="{base + 3 * s}" rx="{w * .55}" ry="{4 * s}" fill="rgba(0,0,0,.22)"/>
    <rect x="{cx - w / 2}" y="{base - 12 * s}" width="{w}" height="{12 * s}" rx="{5 * s}" fill="#D98A3D"/>
    <rect x="{cx - w / 2 - 2 * s}" y="{base - 22 * s}" width="{w + 4 * s}" height="{11 * s}" rx="{5 * s}" fill="#5A2E1A"/>
    <path d="M{cx - w / 2 - 1 * s},{base - 23 * s} L{cx + w / 2 + 1 * s},{base - 23 * s} L{cx + w / 2 - 8 * s},{base - 15 * s} L{cx + 10 * s},{base - 22 * s} L{cx - 4 * s},{base - 13 * s} L{cx - 14 * s},{base - 22 * s} Z" fill="#FFC21A"/>
    <path d="M{cx - w / 2 - 4 * s},{base - 25 * s} q{6 * s},{-6 * s} {12 * s},0 t{12 * s},0 t{12 * s},0 t{12 * s},0 t{12 * s},0 t{12 * s},0" stroke="#5DB33E" stroke-width="{4.5 * s}" fill="none" stroke-linecap="round"/>
    <rect x="{cx - w / 2 + 4 * s}" y="{base - 31 * s}" width="{w - 8 * s}" height="{5 * s}" rx="{2.5 * s}" fill="#E63B2E"/>
    <path d="M{cx - w / 2},{base - 31 * s} C{cx - w / 2},{base - 62 * s} {cx + w / 2},{base - 62 * s} {cx + w / 2},{base - 31 * s} Z" fill="#E59A45"/>
    <path d="M{cx - w / 2 + 6 * s},{base - 40 * s} C{cx - w / 4},{base - 56 * s} {cx},{base - 57 * s} {cx + 6 * s},{base - 56 * s}" stroke="#F4BC6E" stroke-width="{3 * s}" fill="none" stroke-linecap="round" opacity=".8"/>
    {sesame}
    """


def fries(cx, base, s=1.0, box="#E63B2E"):
    sticks = "".join(
        f'<rect x="{cx + dx * s}" y="{base - (30 + h) * s}" width="{4.2 * s}" height="{(22 + h) * s}" rx="{1.2 * s}" fill="#FFD24A" transform="rotate({rot} {cx + dx * s} {base - 10 * s})"/>'
        for dx, h, rot in [(-11, 6, -10), (-6, 12, -4), (-1, 9, 2), (4, 14, 6), (8, 7, 12), (-3, 3, 0)]
    )
    return f"""
    <ellipse cx="{cx}" cy="{base + 2 * s}" rx="{17 * s}" ry="{3 * s}" fill="rgba(0,0,0,.2)"/>
    {sticks}
    <path d="M{cx - 15 * s},{base - 26 * s} L{cx + 15 * s},{base - 26 * s} L{cx + 11 * s},{base} L{cx - 11 * s},{base} Z" fill="{box}"/>
    <path d="M{cx - 15 * s},{base - 26 * s} Q{cx},{base - 18 * s} {cx + 15 * s},{base - 26 * s}" fill="#FFF4DE" opacity=".9"/>
    """


def soda(cx, base, s=1.0):
    return f"""
    <ellipse cx="{cx}" cy="{base + 2 * s}" rx="{12 * s}" ry="{2.6 * s}" fill="rgba(0,0,0,.2)"/>
    <rect x="{cx + 2 * s}" y="{base - 52 * s}" width="{2.6 * s}" height="{20 * s}" fill="#111" transform="rotate(10 {cx} {base - 40 * s})"/>
    <path d="M{cx - 12 * s},{base - 36 * s} L{cx + 12 * s},{base - 36 * s} L{cx + 9 * s},{base} L{cx - 9 * s},{base} Z" fill="#FFF4DE"/>
    <rect x="{cx - 13 * s}" y="{base - 39 * s}" width="{26 * s}" height="{4 * s}" rx="{2 * s}" fill="#111"/>
    <text x="{cx}" y="{base - 15 * s}" font-family="{MONO}" font-weight="800" font-size="{8 * s}" fill="#E63B2E" text-anchor="middle">SQ</text>
    """


DEFS = """
<defs>
  <radialGradient id="matchaLiquid" cx="40%" cy="35%" r="75%">
    <stop offset="0" stop-color="#A8CB5E"/><stop offset=".6" stop-color="#7AA23F"/><stop offset="1" stop-color="#557A2A"/>
  </radialGradient>
  <linearGradient id="linen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#E9E1CC"/><stop offset="1" stop-color="#D8CCAE"/>
  </linearGradient>
  <radialGradient id="darkMatcha" cx="78%" cy="40%" r="90%">
    <stop offset="0" stop-color="#4E7A30"/><stop offset=".55" stop-color="#2C4A1F"/><stop offset="1" stop-color="#16260F"/>
  </radialGradient>
  <linearGradient id="leftShade" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#14220D" stop-opacity=".85"/><stop offset=".55" stop-color="#14220D" stop-opacity=".25"/><stop offset="1" stop-color="#14220D" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="grill" cx="75%" cy="70%" r="85%">
    <stop offset="0" stop-color="#FF8A2B"/><stop offset=".35" stop-color="#8C2A12"/><stop offset=".75" stop-color="#241210"/><stop offset="1" stop-color="#0E0E0E"/>
  </radialGradient>
  <linearGradient id="leftShadeBlack" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#0E0E0E" stop-opacity=".95"/><stop offset=".5" stop-color="#0E0E0E" stop-opacity=".35"/><stop offset="1" stop-color="#0E0E0E" stop-opacity="0"/>
  </linearGradient>
  <pattern id="halftone" width="7" height="7" patternUnits="userSpaceOnUse">
    <circle cx="3.5" cy="3.5" r="1.1" fill="#E8A800"/>
  </pattern>
  <pattern id="linenWeave" width="4" height="4" patternUnits="userSpaceOnUse">
    <path d="M0,2 H4" stroke="#CFC2A2" stroke-width=".4" opacity=".6"/>
  </pattern>
  <clipPath id="photoCircleL"><circle cx="322" cy="40" r="33"/></clipPath>
  <clipPath id="photoCircleS"><circle cx="322" cy="40" r="33"/></clipPath>
</defs>
"""


def strip_svg(body):
    return (
        '<svg class="stripimg" viewBox="0 0 375 123" preserveAspectRatio="xMidYMid slice">'
        + DEFS
        + body
        + "</svg>"
    )


# ------------------------------------------------------------- strip images


def strip_luluz_classic():
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="#F3EEDC"/>
    <rect width="375" height="64" fill="url(#linen)"/>
    <rect width="375" height="64" fill="url(#linenWeave)"/>
    {matcha_bowl(92, 30, 27)}
    {whisk(205, 22, 0.9, -12)}
    <circle cx="300" cy="34" r="22" fill="#F6F2E7"/><circle cx="300" cy="34" r="17" fill="#E8DCC0"/>
    <path d="M300,24 C307,29 307,38 300,44 C293,38 293,29 300,24 Z" fill="#9DBF62" opacity=".9"/>
    {leaf(160, 50, .8, 40)}{leaf(248, 12, .7, -30)}{leaf(30, 52, .6, 70)}{leaf(350, 54, .7, -60)}
    {chip(370, 4)}
    <text x="187.5" y="85" font-family="{MONO}" font-weight="700" font-size="11.4" fill="#4F7A2B"
          text-anchor="middle" letter-spacing="1.1">6 MORE TO A FREE MATCHA</text>
    {dots(8, 2, 106, "#23361A", r=7.6)}
    """
    )


def strip_luluz_big():
    cups = []
    x0, x1 = 30, 345
    step = (x1 - x0) / 7
    for i in range(8):
        cx = x0 + i * step
        if i < 2:
            cups.append(
                f'<path d="M{cx - 9},{92} L{cx + 9},{92} L{cx + 7},{108} L{cx - 7},{108} Z" fill="#F3EEDC"/>'
                f'<ellipse cx="{cx}" cy="92" rx="9" ry="2.6" fill="#9DBF62"/>'
            )
        else:
            cups.append(
                f'<path d="M{cx - 9},{92} L{cx + 9},{92} L{cx + 7},{108} L{cx - 7},{108} Z" fill="none" stroke="#C9D7A5" stroke-width="1.4" opacity=".9"/>'
            )
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="url(#darkMatcha)"/>
    {matcha_bowl(318, 34, 52)}
    {whisk(248, 66, 1.0, 20)}
    {leaf(214, 18, .9, -30, "#5E8A33")}{leaf(360, 92, .8, 40, "#5E8A33")}
    <rect width="375" height="123" fill="url(#leftShade)"/>
    <rect y="82" width="375" height="41" fill="#14220D" opacity=".55"/>
    {''.join(cups)}
    {chip(370, 4, dark=True)}
    """
    )


def strip_luluz_board():
    tiles = []
    data = [("23", "HAD IN TOTAL"), ("3", "THIS TICKET"), ("6", "TO BONUS")]
    for i, (num, lab) in enumerate(data):
        x = 12 + i * 79
        fill = "#FFFFFF" if i < 2 else "#23361A"
        fg = "#23361A" if i < 2 else "#F3EEDC"
        sub = "#6B8E3D" if i < 2 else "#B9D47A"
        tiles.append(
            f'<rect x="{x}" y="10" width="72" height="62" rx="9" fill="{fill}"/>'
            f'<text x="{x + 9}" y="45" font-family="{MONO}" font-weight="700" font-size="29" fill="{fg}">{num}</text>'
            f'<text x="{x + 9}" y="62" font-family="{MONO}" font-weight="600" font-size="7" fill="{sub}" letter-spacing=".5">{lab}</text>'
        )
    leaves = []
    x0, x1 = 28, 347
    step = (x1 - x0) / 7
    for i in range(8):
        cx = x0 + i * step
        if i < 2:
            leaves.append(leaf(cx, 99, 1.05, 0, "#4F7A2B"))
        else:
            leaves.append(leaf(cx, 99, 1.05, 0, "none", "#8FAE5B", "2.2 1.8"))
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="#E4EBCF"/>
    <g clip-path="url(#photoCircleL)">
      <rect x="270" y="0" width="100" height="100" fill="url(#linen)"/>
      {matcha_bowl(322, 40, 24)}
      {whisk(350, 66, .6, -30)}
    </g>
    <circle cx="322" cy="40" r="33" fill="none" stroke="#FFFFFF" stroke-width="3"/>
    <rect x="12" y="80" width="351" height="0.8" fill="#BFCF98"/>
    {''.join(tiles)}
    {''.join(leaves)}
    {chip(371, 2, "PLACEHOLDER", dark=False)}
    """
    )


def strip_snaq_classic():
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="#FFF4DE"/>
    <rect width="375" height="64" fill="#FFC21A"/>
    <rect width="375" height="64" fill="url(#halftone)" opacity=".55"/>
    {fries(70, 60, .95)}
    {burger(187, 60, .95)}
    {soda(300, 60, .95)}
    {chip(370, 4)}
    <text x="187.5" y="85" font-family="{MONO}" font-weight="800" font-size="11.4" fill="#E63B2E"
          text-anchor="middle" letter-spacing="1.1">5 MORE TO A FREE BURGER</text>
    {dots(8, 3, 106, "#111111", r=7.6)}
    """
    )


def mini_burger(cx, cy, filled):
    if filled:
        return (
            f'<path d="M{cx - 10},{cy - 1} C{cx - 10},{cy - 13} {cx + 10},{cy - 13} {cx + 10},{cy - 1} Z" fill="#FFC21A"/>'
            f'<rect x="{cx - 11}" y="{cy}" width="22" height="3.4" rx="1.7" fill="#5DB33E"/>'
            f'<rect x="{cx - 10.5}" y="{cy + 3.6}" width="21" height="4" rx="2" fill="#F4E3B5"/>'
            f'<rect x="{cx - 10}" y="{cy + 8}" width="20" height="4.5" rx="2" fill="#FFC21A"/>'
        )
    return (
        f'<path d="M{cx - 10},{cy - 1} C{cx - 10},{cy - 13} {cx + 10},{cy - 13} {cx + 10},{cy - 1} Z" fill="none" stroke="#FFC21A" stroke-width="1.3" opacity=".75"/>'
        f'<rect x="{cx - 10}" y="{cy + 2}" width="20" height="4" rx="2" fill="none" stroke="#FFC21A" stroke-width="1.2" opacity=".75"/>'
        f'<rect x="{cx - 10}" y="{cy + 8}" width="20" height="4.5" rx="2" fill="none" stroke="#FFC21A" stroke-width="1.3" opacity=".75"/>'
    )


def strip_snaq_big():
    x0, x1 = 30, 345
    step = (x1 - x0) / 7
    icons = "".join(mini_burger(x0 + i * step, 97, i < 3) for i in range(8))
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="url(#grill)"/>
    <g opacity=".35">{''.join(f'<rect x="{-20 + i * 26}" y="0" width="6" height="123" fill="#000" transform="skewX(-18)"/>' for i in range(18))}</g>
    {burger(300, 72, 1.25)}
    {fries(218, 70, .85, "#FFC21A")}
    <rect width="375" height="123" fill="url(#leftShadeBlack)"/>
    <rect y="80" width="375" height="43" fill="#0E0E0E" opacity=".7"/>
    {icons}
    {chip(370, 4, dark=True)}
    """
    )


def strip_snaq_board():
    tiles = []
    data = [("41", "HAD IN TOTAL"), ("4", "THIS TICKET"), ("5", "TO BONUS")]
    for i, (num, lab) in enumerate(data):
        x = 12 + i * 79
        fill = "#111111" if i < 2 else "#E63B2E"
        fg = "#FFC21A" if i < 2 else "#FFFFFF"
        sub = "#FFF4DE"
        tiles.append(
            f'<rect x="{x}" y="10" width="72" height="62" rx="4" fill="{fill}"/>'
            f'<text x="{x + 9}" y="45" font-family="{MONO}" font-weight="800" font-size="29" fill="{fg}">{num}</text>'
            f'<text x="{x + 9}" y="62" font-family="{MONO}" font-weight="700" font-size="7" fill="{sub}" letter-spacing=".5">{lab}</text>'
        )
    x0, x1 = 28, 347
    step = (x1 - x0) / 7
    stamps = []
    for i in range(8):
        cx = x0 + i * step
        if i < 3:
            stamps.append(
                f'<circle cx="{cx}" cy="100" r="10.5" fill="#111"/>'
                f'<text x="{cx}" y="104" font-family="{MONO}" font-weight="800" font-size="11" fill="#FFC21A" text-anchor="middle">S</text>'
            )
        else:
            stamps.append(
                f'<circle cx="{cx}" cy="100" r="9.6" fill="none" stroke="#111" stroke-width="1.8" stroke-dasharray="3 2.2"/>'
            )
    return strip_svg(
        f"""
    <rect width="375" height="123" fill="#FFC21A"/>
    <rect width="375" height="123" fill="url(#halftone)" opacity=".45"/>
    <g clip-path="url(#photoCircleS)">
      <rect x="270" y="0" width="100" height="100" fill="#FFF4DE"/>
      {burger(322, 60, .8)}
    </g>
    <circle cx="322" cy="40" r="33" fill="none" stroke="#111" stroke-width="3"/>
    <rect x="12" y="80" width="351" height="1.2" fill="#111"/>
    {''.join(tiles)}
    {''.join(stamps)}
    {chip(371, 2, "PLACEHOLDER", dark=False)}
    """
    )


# ------------------------------------------------------------- logo images


def logo_luluz(style):
    # Square mark + optional monospace wordmark: both live in the logo image.
    if style == "classic":
        return f"""<svg class="logo" viewBox="0 0 118 34" style="height:34px">
          <rect width="34" height="34" rx="8" fill="#4F7A2B"/>
          <path d="M17,7 C25,12 25,22 17,27 C9,22 9,12 17,7 Z" fill="#F3EEDC"/>
          <path d="M17,10 L17,26" stroke="#4F7A2B" stroke-width="1.2"/>
          <text x="42" y="23" font-family="{MONO}" font-weight="700" font-size="16" fill="#23361A" letter-spacing="2">LULUZ</text>
        </svg>"""
    if style == "big":
        return """<svg class="logo" viewBox="0 0 34 34" style="height:32px">
          <circle cx="17" cy="17" r="17" fill="#F3EEDC"/>
          <path d="M17,7 C25,12 25,22 17,27 C9,22 9,12 17,7 Z" fill="#4F7A2B"/>
          <path d="M17,10 L17,26" stroke="#F3EEDC" stroke-width="1.2"/>
        </svg>"""
    return """<svg class="logo" viewBox="0 0 34 34" style="height:32px">
          <rect width="34" height="34" rx="17" fill="#23361A"/>
          <text x="17" y="22.5" font-family="'SFMono', Menlo, monospace" font-weight="700" font-size="14" fill="#B9D47A" text-anchor="middle">lz</text>
        </svg>"""


def logo_snaq(style):
    if style == "classic":
        return f"""<svg class="logo" viewBox="0 0 108 34" style="height:34px">
          <rect width="34" height="34" rx="4" fill="#111"/>
          <text x="17" y="23.5" font-family="{MONO}" font-weight="800" font-size="17" fill="#FFC21A" text-anchor="middle">S</text>
          <rect x="7" y="27" width="20" height="2.4" fill="#E63B2E"/>
          <text x="42" y="23" font-family="{MONO}" font-weight="800" font-size="16" fill="#111" letter-spacing="2">SNAQ</text>
        </svg>"""
    if style == "big":
        return f"""<svg class="logo" viewBox="0 0 34 34" style="height:32px">
          <rect width="34" height="34" rx="4" fill="#FFC21A"/>
          <text x="17" y="23.5" font-family="{MONO}" font-weight="800" font-size="17" fill="#111" text-anchor="middle">S</text>
        </svg>"""
    return f"""<svg class="logo" viewBox="0 0 34 34" style="height:32px">
          <circle cx="17" cy="17" r="17" fill="#FFC21A"/>
          <text x="17" y="23" font-family="{MONO}" font-weight="800" font-size="15" fill="#E63B2E" text-anchor="middle">SQ</text>
        </svg>"""


# ------------------------------------------------------------------ designs

DESIGNS = [
    dict(
        file="luluz-1-classic.png",
        title="Luluz · 1 Classic stamps",
        bg="#F3EEDC", fg="#23361A", label="#6B8E3D",
        logo=logo_luluz("classic"), logoText=None,
        headers=[("HAD", "23"), ("TICKET", "3"), ("TO BONUS", "6")],
        strip=strip_luluz_classic(), primary=None,
        fields=[],
        qr="LULUZ-C0042-7F3A", alt="Scan",
    ),
    dict(
        file="luluz-2-bignumber.png",
        title="Luluz · 2 Big number",
        bg="#23361A", fg="#F3EEDC", label="#B9D47A",
        logo=logo_luluz("big"), logoText="Luluz",
        headers=[("STAMPS", "2 / 8")],
        strip=strip_luluz_big(), primary=("23", "ITEMS HAD AT LULUZ"),
        fields=[("THIS TICKET", "3"), ("NEXT REWARD", "6 more to a free matcha")],
        qr="LULUZ-C0042-7F3A", alt="Scan · #0042",
    ),
    dict(
        file="luluz-3-board.png",
        title="Luluz · 3 Counter board",
        bg="#E4EBCF", fg="#23361A", label="#5E7F3A",
        logo=logo_luluz("board"), logoText="Luluz Matcha",
        headers=[("PIAȚA AMZEI", "Club")],
        strip=strip_luluz_board(), primary=None,
        fields=[("NEXT REWARD", "6 MORE TO A FREE MATCHA"), ("MEMBER", "#0042")],
        qr="LULUZ-C0042-7F3A", alt="Scan",
    ),
    dict(
        file="snaq-1-classic.png",
        title="SNAQ Bar · 1 Classic stamps",
        bg="#FFF4DE", fg="#111111", label="#E63B2E",
        logo=logo_snaq("classic"), logoText=None,
        headers=[("HAD", "41"), ("TICKET", "4"), ("TO BONUS", "5")],
        strip=strip_snaq_classic(), primary=None,
        fields=[],
        qr="SNAQ-C0117-2B9E", alt="Scan",
    ),
    dict(
        file="snaq-2-bignumber.png",
        title="SNAQ Bar · 2 Big number",
        bg="#111111", fg="#FFC21A", label="#F4E3B5",
        logo=logo_snaq("big"), logoText="SNAQ Bar",
        headers=[("STAMPS", "3 / 8")],
        strip=strip_snaq_big(), primary=("41", "ITEMS HAD AT SNAQ"),
        fields=[("THIS TICKET", "4"), ("NEXT REWARD", "5 more to a free burger")],
        qr="SNAQ-C0117-2B9E", alt="Scan · #0117",
    ),
    dict(
        file="snaq-3-board.png",
        title="SNAQ Bar · 3 Counter board",
        bg="#E63B2E", fg="#FFFFFF", label="#FFD9A0",
        logo=logo_snaq("board"), logoText="SNAQ BAR",
        headers=[("BURGERS", "& SNAQS")],
        strip=strip_snaq_board(), primary=None,
        fields=[("NEXT REWARD", "5 MORE TO A FREE BURGER"), ("MEMBER", "#0117")],
        qr="SNAQ-C0117-2B9E", alt="Scan",
    ),
]

CSS = """
@font-face { font-family: 'SFMono'; src: url('file:///System/Library/Fonts/SFNSMono.ttf'); }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 920px; height: 1300px; overflow: hidden; }
body { font-family: -apple-system, 'SF Pro Text', system-ui, sans-serif; background: #F2F2F7;
       -webkit-font-smoothing: antialiased; }
.status { height: 54px; display: flex; align-items: center; justify-content: space-between;
          padding: 8px 56px 0 70px; font-weight: 600; font-size: 30px; color: #000; }
.status .icons { display: flex; gap: 12px; align-items: center; }
.nav { height: 76px; display: flex; align-items: center; justify-content: space-between; padding: 0 40px; }
.nav .done { color: #007AFF; font-size: 34px; font-weight: 600; }
.nav .more { width: 58px; height: 58px; border-radius: 29px; background: #E3E3E8; display: flex;
             align-items: center; justify-content: center; gap: 5px; }
.nav .more i { width: 7px; height: 7px; border-radius: 4px; background: #007AFF; display: block; }
.cardwrap { position: absolute; left: 30px; top: 136px; }
.cardwrap > .zoom { zoom: 2.5073; }
.card { width: 343px; height: 438px; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column;
        box-shadow: 0 2px 10px rgba(0,0,0,.14), 0 0 0 .5px rgba(0,0,0,.06); position: relative; }
.top { height: 52px; display: flex; align-items: center; padding: 0 13px; gap: 8px; flex: none; }
.logo { display: block; flex: none; }
.logotext { font-size: 16px; font-weight: 600; letter-spacing: -.2px; white-space: nowrap; }
.spacer { flex: 1; }
.headers { display: flex; gap: 12px; text-align: right; }
.f .l { font-size: 9px; font-weight: 600; letter-spacing: .25px; text-transform: uppercase; white-space: nowrap; }
.f .v { font-size: 17px; font-weight: 400; letter-spacing: -.2px; white-space: nowrap; margin-top: 1px; }
.strip { position: relative; width: 343px; height: 112.5px; flex: none; }
.stripimg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.primary { position: absolute; left: 14px; top: 6px; }
.primary .v { font-size: 46px; font-weight: 300; letter-spacing: -1px; line-height: 1.05; }
.primary .l { font-size: 10px; font-weight: 600; letter-spacing: .3px; margin-top: 0; }
.fields { display: flex; gap: 18px; padding: 10px 14px 0; flex: none; }
.fields .v { font-size: 15px; }
.bar { flex: 1; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 16px; }
.qrbox { background: #fff; border-radius: 7px; padding: 9px 9px 6px; text-align: center; }
.qrbox svg { width: 132px; height: 132px; display: block; }
.qrbox .alt { font-size: 11.5px; color: #000; margin-top: 4px; font-weight: 500; }
.note { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; font-size: 21px; color: #8E8E93; }
.note b { color: #3C3C43; font-weight: 600; }
"""

STATUS_ICONS = """<span class="icons">
<svg width="36" height="22" viewBox="0 0 18 11"><rect x="0" y="7" width="3" height="4" rx=".8"/><rect x="5" y="5" width="3" height="6" rx=".8"/><rect x="10" y="2.5" width="3" height="8.5" rx=".8"/><rect x="15" y="0" width="3" height="11" rx=".8"/></svg>
<svg width="32" height="23" viewBox="0 0 16 11.5"><path d="M8,11.5 L5.6,9 A3.4,3.4 0 0 1 10.4,9 Z"/><path d="M3.6,7 A6.2,6.2 0 0 1 12.4,7 L11.1,8.3 A4.4,4.4 0 0 0 4.9,8.3 Z"/><path d="M1.4,4.8 A9.4,9.4 0 0 1 14.6,4.8 L13.3,6.1 A7.6,7.6 0 0 0 2.7,6.1 Z"/></svg>
<svg width="54" height="25" viewBox="0 0 27 12.5"><rect x=".5" y=".5" width="23" height="11.5" rx="3.5" fill="none" stroke="#000" opacity=".4"/><rect x="2" y="2" width="17" height="8.5" rx="2"/><path d="M25,4.2 v4 a2,2 0 0 0 0,-4z" opacity=".4"/></svg>
</span>"""


def field(l, v, cls="f"):
    return f'<div class="{cls}"><div class="l">{l}</div><div class="v">{v}</div></div>'


def card_html(d):
    headers = "".join(field(l, v) for l, v in d["headers"])
    logotext = f'<div class="logotext">{d["logoText"]}</div>' if d["logoText"] else ""
    primary = (
        f'<div class="primary"><div class="v">{d["primary"][0]}</div><div class="l">{d["primary"][1]}</div></div>'
        if d["primary"]
        else ""
    )
    fields = (
        '<div class="fields">' + "".join(field(l, v) for l, v in d["fields"]) + "</div>"
        if d["fields"]
        else ""
    )
    return f"""
<div class="card" style="background:{d['bg']}; color:{d['fg']}">
  <style>.c-{id(d)} .l {{ color: {d['label']}; }}</style>
  <div class="top c-{id(d)}">{d['logo']}{logotext}<div class="spacer"></div><div class="headers">{headers}</div></div>
  <div class="strip c-{id(d)}">{d['strip']}{primary}</div>
  <div class="c-{id(d)}">{fields}</div>
  <div class="bar"><div class="qrbox">{qr_svg(d['qr'])}<div class="alt">{d['alt']}</div></div></div>
</div>"""


def page(d):
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<div class="status"><span>9:41</span>{STATUS_ICONS}</div>
<div class="nav"><span class="done">Done</span><span class="more"><i></i><i></i><i></i></span></div>
<div class="cardwrap"><div class="zoom">{card_html(d)}</div></div>
<div class="note"><b>{d['title']}</b> · placeholder logo, colours &amp; photo</div>
</body></html>"""


# --------------------------------------------------------- Google mapping

GOOGLE_CSS = """
@font-face { font-family: 'SFMono'; src: url('file:///System/Library/Fonts/SFNSMono.ttf'); }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 900px; overflow: hidden; }
body { font-family: Roboto, -apple-system, system-ui, sans-serif; background: #F1F3F4; color: #202124;
       -webkit-font-smoothing: antialiased; }
h1 { position: absolute; left: 48px; top: 34px; font-size: 30px; font-weight: 600; }
h1 span { font-weight: 400; color: #5F6368; font-size: 22px; margin-left: 10px; }
.gcard { position: absolute; left: 48px; top: 100px; width: 420px; border-radius: 28px; overflow: hidden;
         box-shadow: 0 2px 8px rgba(0,0,0,.18); }
.ghead { display: flex; align-items: center; gap: 12px; padding: 22px 22px 6px; }
.glogo { width: 40px; height: 40px; border-radius: 20px; overflow: hidden; flex: none; }
.glogo svg { width: 40px; height: 40px; display: block; }
.gissuer { font-size: 17px; font-weight: 500; }
.gtitle { font-size: 28px; font-weight: 400; padding: 8px 22px 16px; }
.grow { display: flex; gap: 22px; padding: 0 22px 14px; }
.grow .l { font-size: 12px; opacity: .8; }
.grow .v { font-size: 20px; margin-top: 2px; }
.gbar { display: flex; justify-content: center; padding: 8px 0 18px; }
.gbar .box { background: #fff; border-radius: 14px; padding: 14px 14px 8px; text-align: center; }
.gbar svg { width: 170px; height: 170px; display: block; }
.gbar .alt { font-size: 13px; color: #202124; margin-top: 4px; }
.ghero svg { width: 420px; height: 137px; display: block; }
.tag { position: absolute; background: #1A73E8; color: #fff; font: 600 13px/22px 'SFMono', Menlo, monospace;
       min-width: 22px; height: 22px; border-radius: 11px; text-align: center; padding: 0 6px; }
.map { position: absolute; left: 520px; top: 100px; width: 640px; }
.map .row { display: flex; gap: 14px; align-items: flex-start; padding: 13px 0; border-bottom: 1px solid #DADCE0; }
.map .row .tag { position: static; flex: none; }
.map .what { width: 200px; font-size: 19px; font-weight: 600; }
.map .how { flex: 1; font-size: 18px; color: #3C4043; line-height: 1.35; }
.map code { font-family: 'SFMono', Menlo, monospace; font-size: 13.5px; background: #E8EAED; padding: 1px 5px; border-radius: 4px; color: #174EA6; }
.limits { position: absolute; left: 520px; bottom: 34px; width: 640px; font-size: 16px; color: #5F6368; line-height: 1.45; }
"""


def google_page(b):
    rows = "".join(
        f'<div class="row"><span class="tag">{n}</span><div class="what">{w}</div><div class="how">{h}</div></div>'
        for n, w, h in b["rows"]
    )
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>{GOOGLE_CSS}</style></head><body>
<h1>{b['name']} on Google Wallet<span>loyalty card · placeholder brand</span></h1>
<div class="gcard" style="background:{b['bg']}; color:{b['fg']}">
  <div class="ghead"><div class="glogo">{b['logo']}</div><div class="gissuer">{b['issuer']}</div></div>
  <div class="gtitle">{b['program']}</div>
  <div class="grow"><div><div class="l">Stamps</div><div class="v">{b['stamps']}</div></div>
    <div><div class="l">Items had</div><div class="v">{b['had']}</div></div></div>
  <div class="grow"><div><div class="l">This ticket</div><div class="v">{b['ticket']}</div></div>
    <div><div class="l">Next reward</div><div class="v">{b['next']}</div></div></div>
  <div class="gbar"><div class="box">{qr_svg(b['qr'])}<div class="alt">{b['alt']}</div></div></div>
  <div class="ghero">{b['hero']}</div>
</div>
<span class="tag" style="left:30px; top:120px">1</span>
<span class="tag" style="left:30px; top:178px">2</span>
<span class="tag" style="left:30px; top:240px">3</span>
<span class="tag" style="left:30px; top:306px">4</span>
<span class="tag" style="left:30px; top:470px">5</span>
<span class="tag" style="left:30px; top:630px">6</span>
<div class="map">{rows}</div>
<div class="limits">{b['limits']}</div>
</body></html>"""


def google_brand(name, bg, fg, logo, issuer, program, stamps, had, ticket, nxt, qr, alt, hero, apple_note):
    rows = [
        ("1", "Logo + name", "<code>programLogo</code> (Google crops it to a circle) + <code>issuerName</code>. Apple: logo image + logoText."),
        ("2", "Card title", f"<code>programName</code> = “{program}”. Apple has no title; it is in the logo."),
        ("3", "Stamps + items had", "<code>loyaltyPoints</code> (label “Stamps”, balance.string) and <code>secondaryLoyaltyPoints</code> (label “Items had”, balance.int). Apple: header / primary fields."),
        ("4", "This ticket + next reward", "two <code>textModulesData</code> items placed in a row by <code>classTemplateInfo.cardTemplateOverride</code>. Apple: secondary / auxiliary fields."),
        ("5", "QR", "<code>barcode</code> type QR_CODE, same value as Apple, <code>alternateText</code> under it."),
        ("6", "Stamp row picture", "<code>heroImage</code> 1032×336 px: the same art as the Apple strip (375×123 pt is the same 3:1 shape), stamps drawn in, regenerated per update."),
    ]
    return dict(
        name=name, bg=bg, fg=fg, logo=logo, issuer=issuer, program=program, stamps=stamps,
        had=had, ticket=ticket, next=nxt, qr=qr, alt=alt, hero=hero, rows=rows, tag1="",
        limits="Google limits: one background colour (<code>hexBackgroundColor</code>); Google picks the text colour and font itself, "
        "so no monospace or label colour; the hero image sits at the bottom, not under the logo. "
        f"{apple_note}",
    )


GOOGLE = [
    ("luluz-google.png", google_brand(
        "Luluz", "#4F7A2B", "#FFFFFF",
        """<svg viewBox="0 0 34 34"><rect width="34" height="34" fill="#F3EEDC"/><path d="M17,7 C25,12 25,22 17,27 C9,22 9,12 17,7 Z" fill="#4F7A2B"/><path d="M17,10 L17,26" stroke="#F3EEDC" stroke-width="1.2"/></svg>""",
        "Luluz", "Matcha Club", "2 / 8", "23", "3", "6 more to a free matcha",
        "LULUZ-C0042-7F3A", "#0042", strip_luluz_classic(),
        "Works the same for all three Luluz designs; design 3 would put its counter tiles in the hero image.")),
    ("snaq-google.png", google_brand(
        "SNAQ Bar", "#111111", "#FFFFFF",
        """<svg viewBox="0 0 34 34"><rect width="34" height="34" fill="#FFC21A"/><text x="17" y="23.5" font-family="'SFMono', Menlo, monospace" font-weight="800" font-size="17" fill="#111" text-anchor="middle">S</text></svg>""",
        "SNAQ Bar", "SNAQ Points", "3 / 8", "41", "4", "5 more to a free burger",
        "SNAQ-C0117-2B9E", "#0117", strip_snaq_classic(),
        "Works the same for all three SNAQ designs; design 3 would put its counter tiles in the hero image.")),
]

# ------------------------------------------------------------------ render


def render(html, out_png, w, h, tmp, profile):
    src = os.path.join(tmp, os.path.basename(out_png) + ".html")
    with open(src, "w") as f:
        f.write(html)
    subprocess.run(
        [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
         "--no-default-browser-check", f"--user-data-dir={profile}", "--force-device-scale-factor=1",
         f"--window-size={w},{h}", f"--screenshot={out_png}", "file://" + src],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )


def main():
    tmp = tempfile.mkdtemp(prefix="wallet-design-")
    profile = os.path.join(tmp, "chrome-profile")
    try:
        for d in DESIGNS:
            render(page(d), os.path.join(OUT, d["file"]), 920, 1300, tmp, profile)
            print("wrote", d["file"])
        for fname, b in GOOGLE:
            render(google_page(b), os.path.join(OUT, fname), 1200, 900, tmp, profile)
            print("wrote", fname)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
