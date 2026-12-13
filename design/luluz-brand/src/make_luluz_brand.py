"""Draw 3 lulu.z Apple Wallet storeCard mockups in the brand style, each at an 8 and a 10 goal.

Layout follows Apple Wallet storeCard exactly: logo image, up to 3 headerFields,
a strip image (375x144 pt), optional primaryField over the strip, one row of
secondary/auxiliary fields, QR barcode with altText.
Wallet draws field text in the system font only (one value colour, one label colour),
so brand lettering (TAN Meringue / California Dreamer stand-ins) lives in the strip image,
and every number drawn there is repeated in a text field for screen readers.

Colours, logo, mascot: real, from the lulu.z style guide (see ../STYLE.md).
Fonts in the strip: free Google Fonts stand-ins (Fraunces, Urbanist, Josefin Sans).

Run:  python design/luluz-brand/src/make_luluz_brand.py
Needs: pip install qrcode; Google Chrome; internet for Google Fonts.
"""
import base64
import os
import subprocess

import qrcode

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)  # design/luluz-brand/
ASSETS = os.path.join(OUT, "assets")
BUILD = os.path.join(HERE, "build")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SCALE = 920 / 390  # iPhone 390 pt wide -> 920 px picture
W, H = 375, 144    # strip image, points

# Brand palette (style guide p.14)
SPRUCE = "#1b5632"
ROSE = "#f3c2bc"
CELADON = "#8ecb97"
HONEYDEW = "#ebf6ec"
TEA = "#cefac8"

TITLE = "'Fraunces', Georgia, serif"            # stand-in for TAN Meringue (p.12)
BODY = "'Urbanist', 'Avenir Next', sans-serif"  # Urbanist, primary font (p.11), free
CTA = "'Josefin Sans', 'Avenir Next', sans-serif"  # stand-in for California Dreamer Sans (p.11)
FONTS = ("https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,400..700,100"
         "&family=Urbanist:wght@400;600;700&family=Josefin+Sans:wght@300;400;600&display=block")

# Example customer (same in every picture). 45 items = 5 full 8-cards + 5 = 4 full 10-cards + 5.
LIFETIME = 45
TICKET = 3
FILLED = 5


def img64(name):
    with open(os.path.join(ASSETS, name), "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode()


def qr_svg(data):
    q = qrcode.QRCode(border=0, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(data)
    q.make()
    m = q.get_matrix()
    n = len(m)
    rects = "".join(f'<rect x="{x}" y="{y}" width="1.02" height="1.02"/>'
                    for y, row in enumerate(m) for x, v in enumerate(row) if v)
    return f'<svg viewBox="0 0 {n} {n}" shape-rendering="crispEdges" fill="#000">{rects}</svg>'


def paw(cx, cy, s, fill):
    """Paw print like the dot in the LULU.Z wordmark. s = overall size in pt."""
    k = s / 20
    return (f'<g transform="translate({cx} {cy}) scale({k})" fill="{fill}">'
            '<ellipse cx="0" cy="4" rx="6.2" ry="5"/>'
            '<ellipse cx="-7.2" cy="-2.6" rx="2.5" ry="3.2" transform="rotate(-20 -7.2 -2.6)"/>'
            '<ellipse cx="-2.6" cy="-7" rx="2.5" ry="3.3" transform="rotate(-6 -2.6 -7)"/>'
            '<ellipse cx="2.6" cy="-7" rx="2.5" ry="3.3" transform="rotate(6 2.6 -7)"/>'
            '<ellipse cx="7.2" cy="-2.6" rx="2.5" ry="3.2" transform="rotate(20 7.2 -2.6)"/>'
            '</g>')


def svg(body, defs=""):
    return f'<svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg"><defs>{defs}</defs>{body}</svg>'


# ---------------- Design 1: Spruce Ritual ----------------
def strip_1(goal):
    left = goal - FILLED
    n = goal
    gap = (W - 28) / n
    r = min(13.5, gap / 2 - 2.5)
    y = 112
    seals = ""
    for i in range(n):
        cx = 14 + gap * (i + .5)
        if i < FILLED:
            seals += f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{TEA}"/>' + paw(cx, y + .5, r * 1.25, SPRUCE)
        elif i == n - 1:
            seals += (f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{ROSE}"/>'
                      f'<text x="{cx}" y="{y + 3}" text-anchor="middle" font-family="{CTA}" font-size="7.4" '
                      f'font-weight="600" letter-spacing=".6" fill="{SPRUCE}">FREE</text>')
        else:
            seals += f'<circle cx="{cx}" cy="{y}" r="{r - .6}" fill="none" stroke="{CELADON}" stroke-width="1.2" stroke-dasharray="2.2 2.2"/>'
    body = f'''
    <rect width="{W}" height="{H}" fill="url(#g1)"/>
    <text x="{W - 16}" y="34" text-anchor="end" font-family="{TITLE}" font-size="21" font-weight="500"
      style="font-variation-settings:'SOFT' 100" fill="{TEA}">Your ritual,</text>
    <text x="{W - 16}" y="58" text-anchor="end" font-family="{TITLE}" font-size="21" font-weight="500"
      style="font-variation-settings:'SOFT' 100" fill="{TEA}">counted.</text>
    <text x="{W - 16}" y="78" text-anchor="end" font-family="{CTA}" font-size="8.6" letter-spacing="2.2"
      fill="{CELADON}">{left} MORE TO A FREE MATCHA</text>
    {seals}'''
    defs = (f'<linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f6139"/>'
            f'<stop offset="1" stop-color="{SPRUCE}"/></linearGradient>')
    return svg(body, defs)


# ---------------- Design 2: Honeydew Kokoro (brand lettering + mascot) ----------------
def strip_2(goal):
    n = goal
    gap = (W - 28) / n
    r = min(12.5, gap / 2 - 3)
    y = 118
    seals = ""
    for i in range(n):
        cx = 14 + gap * (i + .5)
        if i < FILLED:      # approved pair: spruce ring, celadon centre (p.15)
            seals += f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{SPRUCE}"/><circle cx="{cx}" cy="{y}" r="{r * .55}" fill="{CELADON}"/>'
        elif i == n - 1:    # approved pair: rose ring, spruce centre (p.15)
            seals += f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{ROSE}"/>' + paw(cx, y + .5, r * 1.15, SPRUCE)
        else:               # approved pair: honeydew ring line, celadon centre
            seals += f'<circle cx="{cx}" cy="{y}" r="{r - .5}" fill="{HONEYDEW}" stroke="{CELADON}" stroke-width="1"/>'
    body = f'''
    <rect width="{W}" height="{H}" fill="{TEA}"/>
    <image href="{img64('luluz-mascot-spruce.png')}" x="252" y="6" width="110" height="94" opacity=".95"/>
    <text x="16" y="70" font-family="{TITLE}" font-size="66" font-weight="600"
      style="font-variation-settings:'SOFT' 100,'opsz' 144" letter-spacing="-1.5" fill="{SPRUCE}">{LIFETIME}</text>
    <text x="{16 + len(str(LIFETIME)) * 38 + 8}" y="40" font-family="{BODY}" font-size="12.5" font-weight="700" fill="{SPRUCE}">items from</text>
    <text x="{16 + len(str(LIFETIME)) * 38 + 8}" y="57" font-family="{BODY}" font-size="12.5" font-weight="700" fill="{SPRUCE}">lulu.z, so far</text>
    <text x="16" y="94" font-family="{CTA}" font-size="8.6" letter-spacing="2.2" fill="{SPRUCE}">MADE WITH CARE · {goal} SEALS = 1 MATCHA</text>
    {seals}'''
    return svg(body)


# ---------------- Design 3: Tile Wall (subway tiles from p.16-18) ----------------
def strip_3(goal):
    cols = goal // 2
    rows = 2
    x0 = 150
    tw = (W - x0 - 12) / cols
    th = 50
    y0 = 16
    wall = ""
    # background brick tiles behind (celadon wall with honeydew grout)
    for ry in range(0, 7):
        off = 0 if ry % 2 == 0 else 21
        for rx in range(-1, 10):
            wall += (f'<rect x="{x0 - 8 + rx * 42 + off}" y="{ry * 21 - 4}" width="40" height="19" rx="1.5" '
                     f'fill="{CELADON}"/>')
    tiles = ""
    for i in range(goal):
        c, r = i % cols, i // cols
        x = x0 + c * tw + 2
        y = y0 + r * (th + 6)
        w = tw - 4
        if i < FILLED:
            tiles += (f'<rect x="{x}" y="{y}" width="{w}" height="{th}" rx="3" fill="{SPRUCE}"/>'
                      f'<rect x="{x + 3}" y="{y + 3}" width="{w * .45}" height="5" rx="2.5" fill="#fff" opacity=".18"/>'
                      + paw(x + w / 2, y + th / 2 + 1, min(w, th) * .52, TEA))
        elif i == goal - 1:
            tiles += (f'<rect x="{x}" y="{y}" width="{w}" height="{th}" rx="3" fill="{ROSE}"/>'
                      f'<text x="{x + w / 2}" y="{y + th / 2 + 3}" text-anchor="middle" font-family="{CTA}" '
                      f'font-size="8" font-weight="600" letter-spacing=".8" fill="{SPRUCE}">FREE</text>')
        else:
            tiles += f'<rect x="{x}" y="{y}" width="{w}" height="{th}" rx="3" fill="{HONEYDEW}" stroke="{SPRUCE}" stroke-opacity=".25" stroke-width=".8"/>'
            tiles += f'<text x="{x + w / 2}" y="{y + th / 2 + 3}" text-anchor="middle" font-family="{BODY}" font-size="8" font-weight="600" fill="{CELADON}">{i + 1}</text>'
    body = f'''
    <rect width="{W}" height="{H}" fill="{HONEYDEW}"/>
    <g clip-path="url(#c3)">{wall}</g>
    <rect x="0" y="0" width="{x0 - 10}" height="{H}" fill="{ROSE}"/>
    {tiles}
    <text x="14" y="128" font-family="{CTA}" font-size="8.2" letter-spacing="2" fill="{SPRUCE}">MATCHA, NOT A TREND</text>'''
    defs = f'<clipPath id="c3"><rect x="{x0 - 10}" y="0" width="{W}" height="{H}"/></clipPath>'
    return svg(body, defs)


def field(l, v, align="left", fg="#000", lc="#000"):
    return (f'<div class="f" style="text-align:{align}"><div class="l" style="color:{lc}">{l}</div>'
            f'<div class="v" style="color:{fg}">{v}</div></div>')


def design(n, goal):
    left = goal - FILLED
    more = f"{left} MORE TO A FREE MATCHA"
    if n == 1:
        return dict(id="LZ1", name="Spruce Ritual", bg=SPRUCE, fg=HONEYDEW, label=CELADON,
                    logo="luluz-wordmark-white.png",
                    header=[("TICKET", f"{TICKET}"), ("LEFT", f"{left}")],
                    primary=("ITEMS FROM LULU.Z", f"{LIFETIME}"), strip=strip_1(goal),
                    fields=[(more, f"{FILLED} of {goal} seals", "left"), ("MEMBER", "Ana P.", "right")])
    if n == 2:
        return dict(id="LZ2", name="Honeydew Kokoro", bg=HONEYDEW, fg=SPRUCE, label=SPRUCE,
                    logo="luluz-wordmark-spruce.png",
                    header=[("TICKET", f"{TICKET}"), ("LEFT", f"{left}")],
                    primary=None, strip=strip_2(goal),
                    fields=[("ITEMS FROM LULU.Z", f"{LIFETIME}", "left"), (more, f"{FILLED} of {goal} seals", "right")])
    return dict(id="LZ3", name="Tile Wall", bg=ROSE, fg=SPRUCE, label=SPRUCE,
                logo="luluz-wordmark-spruce.png",
                header=[("TICKET", f"{TICKET}"), ("LEFT", f"{left}")],
                primary=("ITEMS FROM LULU.Z", f"{LIFETIME}"), strip=strip_3(goal),
                fields=[(more, f"{FILLED} of {goal} seals", "left"), ("LAST VISIT", "13 Dec", "right")])


CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:390px;height:551px;overflow:hidden}
body{font-family:-apple-system,'SF Pro Text',system-ui,sans-serif;background:linear-gradient(#1d1d1f,#2c2c2e);
 -webkit-font-smoothing:antialiased;position:relative}
.top{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;color:#0a84ff;font-size:16px}
.top .mid{color:#8e8e93;font-size:11px;font-weight:600;letter-spacing:.3px}
.top .more{width:28px;height:28px;border-radius:14px;background:#3a3a3c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;letter-spacing:1px}
.card{position:absolute;left:16px;top:50px;width:358px;border-radius:13px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.hdr{height:58px;display:flex;align-items:center;padding:0 14px;gap:8px}
.logo{flex:1;min-width:0;display:flex;align-items:center}
.logo img{height:23px;display:block}
.hf{display:flex;gap:16px}
.f .l{font-size:9.5px;font-weight:600;letter-spacing:.35px;text-transform:uppercase;white-space:nowrap}
.f .v{font-size:19px;line-height:22px;font-weight:400}
.hf .f{text-align:right}
.strip{position:relative;width:358px;height:137.5px;line-height:0}
.strip svg{width:358px;height:137.5px}
.prim{position:absolute;left:14px;top:14px;line-height:1}
.prim .v{font-size:54px;font-weight:300;letter-spacing:-1.5px}
.prim .l{font-size:10px;font-weight:600;letter-spacing:.4px;margin-top:5px}
.row{display:flex;justify-content:space-between;padding:10px 14px 0 14px;gap:10px}
.row .f .v{font-size:15px;line-height:19px}
.bc{display:flex;justify-content:center;padding:14px 0 16px 0}
.bcbox{background:#fff;border-radius:7px;padding:9px 9px 5px 9px;text-align:center}
.bcbox svg{width:132px;height:132px;display:block}
.bcbox .alt{font-size:10.5px;color:#000;margin-top:4px}
.cap{position:absolute;left:0;right:0;bottom:7px;text-align:center;color:#8e8e93;font-size:8.5px;letter-spacing:.2px}
"""


def card_html(d, goal):
    fg, lc = d["fg"], d["label"]
    hdr = "".join(field(l, v, "right", fg, lc) for l, v in d["header"])
    prim = ""
    if d["primary"]:
        prim = (f'<div class="prim"><div class="v" style="color:{fg if d["id"] != "LZ1" else HONEYDEW}">{d["primary"][1]}</div>'
                f'<div class="l" style="color:{lc}">{d["primary"][0]}</div></div>')
    row = "".join(field(l, v, a, fg, lc) for l, v, a in d["fields"])
    qr = qr_svg("WALLET-LULUZ-CUST-7F3K9Q2M")
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="{FONTS}"><style>{CSS}</style></head><body>
<div class="top"><span>Done</span><span class="mid">{d['id']} · {d['name'].upper()} · GOAL {goal}</span><span class="more">···</span></div>
<div class="card" style="background:{d['bg']}">
  <div class="hdr"><div class="logo"><img src="{img64(d['logo'])}" alt="lulu.z"></div><div class="hf">{hdr}</div></div>
  <div class="strip">{d['strip']}{prim}</div>
  <div class="row">{row}</div>
  <div class="bc"><div class="bcbox">{qr}<div class="alt">Scan at the counter</div></div></div>
</div>
<div class="cap">Real lulu.z logo &amp; colours (style guide) · fonts in the strip are free stand-ins</div>
</body></html>"""


def shoot(html, png, w=390, h=551):
    os.makedirs(BUILD, exist_ok=True)
    src = os.path.join(BUILD, os.path.basename(png).replace(".png", ".html"))
    with open(src, "w") as f:
        f.write(html)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    "--virtual-time-budget=6000",
                    f"--force-device-scale-factor={SCALE}", f"--window-size={w},{h}",
                    f"--screenshot={png}", "file://" + src],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(png)


if __name__ == "__main__":
    for n in (1, 2, 3):
        for goal in (8, 10):
            shoot(card_html(design(n, goal), goal), os.path.join(OUT, f"luluz-brand-{n}-{goal}.png"))
