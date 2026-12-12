"""Draw the 6 WALLET card designs (3 Luluz, 3 SNAQ Bar) and 2 Google Wallet maps.

Each card is laid out exactly as an Apple Wallet storeCard: logo + logoText,
up to 3 headerFields, a strip image (stamps drawn into it), an optional
primaryField over the strip, one row of secondary/auxiliary fields, and a QR
barcode with altText. Wallet draws field text in the system font only, with one
foregroundColor (values) and one labelColor (labels) per pass, so any other font
or colour lives inside an image (logo or strip).

Run:  python design/src/make_cards.py   (needs: pip install qrcode; Google Chrome)
All logos, colours and photos are PLACEHOLDERS, not real brand assets.
"""
import os
import subprocess
import qrcode
import qrcode.image.svg

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)  # design/
BUILD = os.path.join(HERE, "build")
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SCALE = 920 / 390  # iPhone 390 pt wide -> 920 px picture
MONO = "Menlo, 'SF Mono', Courier, monospace"


def qr_svg(data):
    q = qrcode.QRCode(border=0, error_correction=qrcode.constants.ERROR_CORRECT_M)
    q.add_data(data)
    q.make()
    m = q.get_matrix()
    n = len(m)
    rects = "".join(
        f'<rect x="{x}" y="{y}" width="1.02" height="1.02"/>'
        for y, row in enumerate(m) for x, v in enumerate(row) if v)
    return f'<svg viewBox="0 0 {n} {n}" shape-rendering="crispEdges" fill="#000">{rects}</svg>'


def tag(x, y, text="PLACEHOLDER PHOTO", fill="#000", color="#fff"):
    w = len(text) * 5.1 + 10
    return (f'<g><rect x="{x}" y="{y}" width="{w}" height="13" rx="3" fill="{fill}" opacity=".72"/>'
            f'<text x="{x + 5}" y="{y + 9.3}" font-family="{MONO}" font-size="7.5" '
            f'font-weight="700" fill="{color}">{text}</text></g>')


def dots(n_filled, x0, y, gap, r, fill, stroke, total=8, sw=1.8):
    s = ""
    for i in range(total):
        cx = x0 + i * gap
        if i < n_filled:
            s += f'<circle cx="{cx}" cy="{y}" r="{r}" fill="{fill}"/>'
        else:
            s += f'<circle cx="{cx}" cy="{y}" r="{r - sw / 2}" fill="none" stroke="{stroke}" stroke-width="{sw}"/>'
    return s


# ---------- placeholder photos (drawn, not real) ----------
def matcha_photo(w, h, wood="#C9A27A"):
    cx, cy = w * 0.62, h * 0.55
    return f'''
    <defs>
      <linearGradient id="wood" x1="0" x2="1" y1="0" y2=".3">
        <stop offset="0" stop-color="{wood}"/><stop offset="1" stop-color="#A97F57"/></linearGradient>
      <radialGradient id="tea" cx=".45" cy=".4" r=".6">
        <stop offset="0" stop-color="#C6DE8A"/><stop offset=".6" stop-color="#8DB255"/>
        <stop offset="1" stop-color="#5E8232"/></radialGradient>
    </defs>
    <rect width="{w}" height="{h}" fill="url(#wood)"/>
    {''.join(f'<path d="M0 {y} Q{w/2} {y+6} {w} {y-3}" stroke="#8E6845" stroke-width=".7" fill="none" opacity=".35"/>' for y in range(8, int(h), 11))}
    <ellipse cx="{cx+8}" cy="{cy+10}" rx="{h*0.48}" ry="{h*0.42}" fill="#000" opacity=".18"/>
    <circle cx="{cx}" cy="{cy}" r="{h*0.44}" fill="#EDE6D8"/>
    <circle cx="{cx}" cy="{cy}" r="{h*0.36}" fill="url(#tea)"/>
    <path d="M{cx-h*0.2} {cy-4} q12 -10 24 0 t24 0" stroke="#E4F0C4" stroke-width="1.6" fill="none" opacity=".8"/>
    <path d="M{cx-h*0.16} {cy+8} q10 -8 20 0 t20 0" stroke="#E4F0C4" stroke-width="1.3" fill="none" opacity=".6"/>
    <g transform="translate({w*0.2} {h*0.5}) rotate(-25)">
      <rect x="-5" y="-30" width="10" height="34" rx="3" fill="#D9C29A"/>
      {''.join(f'<line x1="0" y1="4" x2="{dx}" y2="34" stroke="#E8D7B5" stroke-width="1.1"/>' for dx in range(-11, 12, 3))}
    </g>
    <circle cx="{w*0.9}" cy="{h*0.22}" r="{h*0.13}" fill="#5D7A3A" opacity=".9"/>
    <circle cx="{w*0.9}" cy="{h*0.22}" r="{h*0.08}" fill="#7FA34B"/>'''


def burger_photo(w, h, bg="#F2B33D"):
    cx, base = w * 0.6, h * 0.82
    bw = h * 0.95
    return f'''
    <rect width="{w}" height="{h}" fill="{bg}"/>
    {''.join(f'<rect x="{x}" y="0" width="9" height="{h}" fill="#fff" opacity=".07" transform="skewX(-20)"/>' for x in range(0, int(w) + 60, 26))}
    <ellipse cx="{cx}" cy="{base+3}" rx="{bw*0.62}" ry="6" fill="#000" opacity=".2"/>
    <rect x="{cx-bw/2}" y="{base-12}" width="{bw}" height="12" rx="6" fill="#C9772E"/>
    <path d="M{cx-bw/2-4} {base-14} h{bw+8} l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 l-6 6 l-6 -5 Z" fill="#6DBB3C"/>
    <rect x="{cx-bw/2-2}" y="{base-27}" width="{bw+4}" height="14" rx="7" fill="#5A2E17"/>
    <path d="M{cx-bw/2} {base-28} h{bw} l-8 9 l-8 -6 l-10 11 l-6 -9 l-12 6 Z" fill="#FFC21A"/>
    <rect x="{cx-bw/2+4}" y="{base-34}" width="{bw-8}" height="6" rx="3" fill="#E0412B"/>
    <path d="M{cx-bw/2} {base-34} q0 -{h*0.42} {bw/2} -{h*0.42} q{bw/2} 0 {bw/2} {h*0.42} Z" fill="#D98A35"/>
    {''.join(f'<ellipse cx="{cx-bw*0.3+i*bw*0.15}" cy="{base-h*0.28-(i%2)*7}" rx="2.4" ry="1.3" fill="#FCEBC5"/>' for i in range(5))}
    <g transform="translate({w*0.17} {h*0.2})">
      {''.join(f'<rect x="{i*7}" y="{(i%3)*2}" width="5" height="{h*0.55}" rx="1.5" fill="#F6CE57" stroke="#D99A1E" stroke-width=".8" transform="rotate({-12+i*6})"/>' for i in range(5))}
      <path d="M-6 {h*0.32} h44 l-6 {h*0.34} h-32 Z" fill="#E0412B"/>
      <text x="16" y="{h*0.53}" text-anchor="middle" font-family="{MONO}" font-size="9" font-weight="800" fill="#fff">S</text>
    </g>'''


# ---------- strip images (375 x 144 pt, Apple storeCard strip) ----------
W, H = 375, 144


def strip_L1():  # reference-like: photo + red mono line + 8 dots
    return f'''<svg viewBox="0 0 {W} {H}">
    <svg width="{W}" height="86" viewBox="0 0 {W} 86">{matcha_photo(W, 86)}</svg>
    {tag(8, 6)}
    <rect y="86" width="{W}" height="58" fill="#F4EEE1"/>
    <text x="16" y="108" font-family="{MONO}" font-size="11.2" font-weight="700" fill="#B8452E" letter-spacing=".2">6 MORE STAMPS TO A FREE MATCHA</text>
    {dots(2, 25, 128, 22, 8.2, "#2E4A2B", "#2E4A2B")}
    </svg>'''


def strip_L2():  # dark green, 2x4 leaf stamps on the right, primary field on the left
    def leaf(cx, cy, on):
        c = "#B5D36E" if on else "none"
        s = "#B5D36E" if on else "#6F8C5A"
        inner = (f'<path d="M{cx-6} {cy+6} Q{cx-7} {cy-7} {cx+7} {cy-7} Q{cx+7} {cy+6} {cx-6} {cy+6} Z" fill="#2A4226"/>'
                 f'<path d="M{cx-6} {cy+6} L{cx+4} {cy-4}" stroke="#B5D36E" stroke-width="1.2"/>') if on else \
                (f'<path d="M{cx-6} {cy+6} Q{cx-7} {cy-7} {cx+7} {cy-7} Q{cx+7} {cy+6} {cx-6} {cy+6} Z" fill="none" stroke="#6F8C5A" stroke-width="1.2"/>')
        return f'<circle cx="{cx}" cy="{cy}" r="17" fill="{c}" stroke="{s}" stroke-width="1.6"/>{inner}'
    st = "".join(leaf(186 + (i % 4) * 46, 44 + (i // 4) * 50, i < 2) for i in range(8))
    return f'''<svg viewBox="0 0 {W} {H}">
    <defs><linearGradient id="g2" x1="0" x2="1"><stop offset="0" stop-color="#23391F"/><stop offset="1" stop-color="#2F4D2A"/></linearGradient></defs>
    <rect width="{W}" height="{H}" fill="url(#g2)"/>
    {''.join(f'<circle cx="{40+i*9}" cy="{120-i*3}" r="{60+i*14}" fill="none" stroke="#3C5D35" stroke-width=".6"/>' for i in range(6))}
    {st}
    {tag(W-118, H-17, "PLACEHOLDER ART", "#000", "#CFE3A4")}
    </svg>'''


def strip_L3():  # hanko seal squares
    boxes = ""
    for i in range(8):
        x = 16 + i * 43.5
        boxes += f'<rect x="{x}" y="62" width="38" height="38" rx="2" fill="#fff" stroke="#24331F" stroke-width="1.1"/>'
        boxes += f'<text x="{x+4}" y="72" font-family="{MONO}" font-size="7" fill="#7C8A72">{i+1:02d}</text>'
        if i < 2:
            boxes += (f'<g transform="rotate({-8+i*11} {x+19} {81})"><circle cx="{x+19}" cy="81" r="14" fill="none" stroke="#C8402F" stroke-width="2.2"/>'
                      f'<circle cx="{x+19}" cy="81" r="10.5" fill="#C8402F" opacity=".9"/>'
                      f'<text x="{x+19}" y="84.5" text-anchor="middle" font-family="{MONO}" font-size="9.5" font-weight="800" fill="#F3F1E7">Lz</text></g>')
    boxes = boxes.replace('<text x="', '<text x="', 1)
    return f'''<svg viewBox="0 0 {W} {H}">
    <rect width="{W}" height="{H}" fill="#E7EDDC"/>
    {''.join(f'<line x1="0" y1="{y}" x2="{W}" y2="{y}" stroke="#D5DEC6" stroke-width=".5"/>' for y in range(6, H, 7))}
    <text x="16" y="30" font-family="{MONO}" font-size="9.5" letter-spacing="2" fill="#24331F">LULUZ · PIATA AMZEI · MATCHA CARD</text>
    <line x1="16" y1="40" x2="{W-16}" y2="40" stroke="#24331F" stroke-width=".8" stroke-dasharray="2 2"/>
    {boxes}
    <text x="16" y="124" font-family="{MONO}" font-size="8.5" fill="#24331F">8 SEALS = 1 MATCHA ON US</text>
    {tag(W-118, 114, "PLACEHOLDER ART", "#24331F", "#E7EDDC")}
    </svg>'''


def strip_S1():  # diner reference-like
    return f'''<svg viewBox="0 0 {W} {H}">
    <svg width="{W}" height="86" viewBox="0 0 {W} 86">{burger_photo(W, 86)}</svg>
    {tag(8, 6)}
    <rect y="86" width="{W}" height="58" fill="#FFF6E4"/>
    <text x="16" y="108" font-family="{MONO}" font-size="11.2" font-weight="700" fill="#D3261F" letter-spacing=".2">5 MORE STAMPS TO A FREE BURGER</text>
    {dots(3, 25, 128, 22, 8.2, "#1B1B1B", "#1B1B1B")}
    </svg>'''


def strip_S2():  # night bar: burger icons 2x4 on stripes
    def bun(cx, cy, on):
        if on:
            return (f'<path d="M{cx-14} {cy-1} q0 -13 14 -13 q14 0 14 13 Z" fill="#FFD23F"/>'
                    f'<rect x="{cx-15}" y="{cy+1}" width="30" height="4" rx="2" fill="#FF5A36"/>'
                    f'<rect x="{cx-14}" y="{cy+7}" width="28" height="6" rx="3" fill="#FFD23F"/>')
        return (f'<path d="M{cx-14} {cy-1} q0 -13 14 -13 q14 0 14 13 Z" fill="none" stroke="#5C5C5C" stroke-width="1.4"/>'
                f'<rect x="{cx-15}" y="{cy+1}" width="30" height="4" rx="2" fill="none" stroke="#5C5C5C" stroke-width="1.2"/>'
                f'<rect x="{cx-14}" y="{cy+7}" width="28" height="6" rx="3" fill="none" stroke="#5C5C5C" stroke-width="1.4"/>')
    icons = "".join(bun(190 + (i % 4) * 46, 46 + (i // 4) * 50, i < 3) for i in range(8))
    return f'''<svg viewBox="0 0 {W} {H}">
    <rect width="{W}" height="{H}" fill="#151515"/>
    {''.join(f'<rect x="{x}" y="-10" width="7" height="{H+20}" fill="#FFD23F" opacity=".06" transform="skewX(-28)"/>' for x in range(0, W + 90, 22))}
    {icons}
    {tag(W-118, H-17, "PLACEHOLDER ART", "#FFD23F", "#151515")}
    </svg>'''


def strip_S3():  # punch card
    holes = ""
    for i in range(8):
        cx = 36 + i * 43.3
        if i < 3:
            holes += f'<circle cx="{cx}" cy="84" r="13" fill="#1A1A1A"/><circle cx="{cx}" cy="84" r="13" fill="none" stroke="#000" stroke-width="2" opacity=".4"/>'
        else:
            holes += f'<circle cx="{cx}" cy="84" r="13" fill="none" stroke="#1A1A1A" stroke-width="1.4" stroke-dasharray="3 2.4"/>'
            holes += f'<text x="{cx}" y="87.5" text-anchor="middle" font-family="{MONO}" font-size="9" fill="#1A1A1A">{i+1}</text>'
    checks = "".join(f'<rect x="{x*12}" y="{(x%2)*8}" width="12" height="8" fill="#1A1A1A"/>' for x in range(32))
    return f'''<svg viewBox="0 0 {W} {H}">
    <rect width="{W}" height="{H}" fill="#FFF4D1"/>
    {checks}<rect y="16" width="{W}" height="3" fill="#D62828"/>
    <text x="16" y="44" font-family="{MONO}" font-size="10" font-weight="700" letter-spacing="1.5" fill="#1A1A1A">SNAQ BAR · PUNCH CARD · NO. 0042</text>
    <line x1="16" y1="54" x2="{W-16}" y2="54" stroke="#1A1A1A" stroke-width=".8"/>
    {holes}
    <text x="16" y="126" font-family="{MONO}" font-size="8.5" fill="#1A1A1A">8 PUNCHES = 1 BURGER FREE</text>
    {tag(W-118, 116, "PLACEHOLDER ART", "#1A1A1A", "#FFF4D1")}
    </svg>'''


# ---------- logos (placeholder) ----------
def logo_luluz(bg, fg, ring):
    return f'''<svg viewBox="0 0 40 40" width="34" height="34"><rect x="1" y="1" width="38" height="38" rx="8" fill="{bg}" stroke="{ring}" stroke-width="1.4" stroke-dasharray="3 2"/>
    <path d="M12 28 Q10 12 28 11 Q29 27 12 28 Z" fill="{fg}"/><path d="M12 28 L24 15" stroke="{bg}" stroke-width="1.6"/></svg>'''


def logo_snaq(bg, fg, ring):
    return f'''<svg viewBox="0 0 40 40" width="34" height="34"><rect x="1" y="1" width="38" height="38" rx="8" fill="{bg}" stroke="{ring}" stroke-width="1.4" stroke-dasharray="3 2"/>
    <text x="20" y="28.5" text-anchor="middle" font-family="Helvetica Neue, Helvetica" font-weight="900" font-size="23" fill="{fg}">S</text></svg>'''


def mono_name(text, color):  # monospace brand name drawn INTO the logo image (Wallet has no custom fonts)
    return f'<div class="mono-name" style="color:{color}">{text}</div>'


# ---------- designs ----------
LULUZ_HDR = [("HAD", "23"), ("TICKET", "3"), ("TO FREE", "6")]
SNAQ_HDR = [("HAD", "11"), ("TICKET", "4"), ("TO FREE", "5")]

DESIGNS = [
    dict(id="L1", brand="Luluz", name="Amzei Cream", file="luluz-1-amzei-cream.png",
         idea="Closest to the Michael's Bagel card: cream card, matcha photo strip, red mono line and 8 green dots drawn in the strip.",
         bg="#F4EEE1", fg="#22331F", label="#B8452E",
         logo=logo_luluz("#2E4A2B", "#B5D36E", "#B8452E"), logo_extra=mono_name("LULUZ&nbsp;MATCHA", "#22331F"),
         logo_text=None, header=LULUZ_HDR, strip=strip_L1(), primary=None,
         fields=[("MEMBER", "Ana P.", "left"), ("STAMPS", "2 of 8", "left"), ("SHOP", "Piața Amzei", "right")],
         qr_alt="Scan"),
    dict(id="L2", brand="Luluz", name="Matcha Field", file="luluz-2-matcha-field.png",
         idea="Dark matcha green card; big '2/8' primary number over the strip, 8 leaf stamps on the right; the 'more to a free matcha' line is a field label.",
         bg="#2A4226", fg="#F2F5E8", label="#B5D36E",
         logo=logo_luluz("#B5D36E", "#2A4226", "#F2F5E8"), logo_extra=None,
         logo_text="Luluz", header=LULUZ_HDR, strip=strip_L2(), primary=("STAMPS", "2/8"),
         fields=[("6 MORE TO A FREE MATCHA", "Free at 8", "left"), ("MEMBER", "Ana P.", "right")],
         qr_alt="Scan at the counter"),
    dict(id="L3", brand="Luluz", name="Hanko Seals", file="luluz-3-hanko-seals.png",
         idea="Light washi-paper card; 8 numbered squares, each visit gets a red round seal; vermilion labels, ink-dark values.",
         bg="#E7EDDC", fg="#24331F", label="#C8402F",
         logo=logo_luluz("#24331F", "#E7EDDC", "#C8402F"), logo_extra=None,
         logo_text="LULUZ", header=LULUZ_HDR, strip=strip_L3(), primary=None,
         fields=[("6 MORE TO A FREE MATCHA", "2 seals so far", "left"), ("LAST VISIT", "12 Dec", "right")],
         qr_alt="Scan"),
    dict(id="S1", brand="SNAQ Bar", name="Diner Classic", file="snaq-1-diner-classic.png",
         idea="Michael's Bagel layout in diner colours: cream card, burger photo strip on mustard, ketchup-red mono line and 8 black dots.",
         bg="#FFF6E4", fg="#1B1B1B", label="#D3261F",
         logo=logo_snaq("#D3261F", "#FFD23F", "#1B1B1B"), logo_extra=mono_name("SNAQ&nbsp;BAR", "#1B1B1B"),
         logo_text=None, header=SNAQ_HDR, strip=strip_S1(), primary=None,
         fields=[("MEMBER", "Radu M.", "left"), ("STAMPS", "3 of 8", "left"), ("BAR", "Bucharest", "right")],
         qr_alt="Scan"),
    dict(id="S2", brand="SNAQ Bar", name="Night Bar", file="snaq-2-night-bar.png",
         idea="Black card with mustard values and hot-orange labels; big '3/8' over the strip, 8 burger icons light up.",
         bg="#151515", fg="#FFD23F", label="#FF6B3D",
         logo=logo_snaq("#FFD23F", "#151515", "#FF6B3D"), logo_extra=None,
         logo_text="SNAQ BAR", header=SNAQ_HDR, strip=strip_S2(), primary=("BURGERS", "3/8"),
         fields=[("5 MORE TO A FREE BURGER", "Free at 8", "left"), ("MEMBER", "Radu M.", "right")],
         qr_alt="Scan at the bar"),
    dict(id="S3", brand="SNAQ Bar", name="Punch Card", file="snaq-3-punch-card.png",
         idea="Loud mustard card like a paper punch ticket: checker band, 8 punch holes, red labels, black values.",
         bg="#FFC727", fg="#1A1A1A", label="#C81E1E",
         logo=logo_snaq("#1A1A1A", "#FFC727", "#C81E1E"), logo_extra=None,
         logo_text="SNAQ", header=SNAQ_HDR, strip=strip_S3(), primary=None,
         fields=[("5 MORE TO A FREE BURGER", "3 punched", "left"), ("LAST VISIT", "12 Dec", "right")],
         qr_alt="Scan"),
]

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:390px;height:551px;overflow:hidden}
body{font-family:-apple-system,'SF Pro Text',system-ui,sans-serif;background:linear-gradient(#1d1d1f,#2c2c2e);
 -webkit-font-smoothing:antialiased;position:relative}
.top{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;color:#0a84ff;font-size:16px}
.top .mid{color:#8e8e93;font-size:11px;font-weight:600;letter-spacing:.3px}
.top .more{width:28px;height:28px;border-radius:14px;background:#3a3a3c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:14px;letter-spacing:1px}
.card{position:absolute;left:16px;top:50px;width:358px;border-radius:13px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.45)}
.hdr{height:58px;display:flex;align-items:center;padding:0 12px 0 12px;gap:8px}
.logo{display:flex;align-items:center;gap:7px;flex:1;min-width:0}
.logotext{font-size:17px;font-weight:600;white-space:nowrap}
.mono-name{font-family:Menlo,'SF Mono',monospace;font-size:12.5px;font-weight:700;letter-spacing:.6px;white-space:nowrap}
.hf{display:flex;gap:12px}
.f .l{font-size:9.5px;font-weight:600;letter-spacing:.35px;text-transform:uppercase;white-space:nowrap}
.f .v{font-size:19px;line-height:22px;font-weight:400}
.hf .f{text-align:right}
.strip{position:relative;width:358px;height:137.5px;line-height:0}
.strip svg{width:358px;height:137.5px}
.prim{position:absolute;left:14px;top:30px;line-height:1}
.prim .v{font-size:46px;font-weight:300;letter-spacing:-1px}
.prim .l{font-size:10px;font-weight:600;letter-spacing:.4px;margin-top:6px}
.row{display:flex;justify-content:space-between;padding:10px 14px 0 14px;gap:10px}
.row .f .v{font-size:15px;line-height:19px}
.bc{display:flex;justify-content:center;padding:14px 0 16px 0}
.bcbox{background:#fff;border-radius:7px;padding:9px 9px 5px 9px;text-align:center}
.bcbox svg{width:132px;height:132px;display:block}
.bcbox .alt{font-size:10.5px;color:#000;margin-top:4px}
.cap{position:absolute;left:0;right:0;bottom:7px;text-align:center;color:#8e8e93;font-size:8.5px;letter-spacing:.2px}
.cap b{color:#ff9f0a;font-weight:700}
"""


def field(l, v, align="left", fg="#000", lc="#000"):
    return (f'<div class="f" style="text-align:{align}"><div class="l" style="color:{lc}">{l}</div>'
            f'<div class="v" style="color:{fg}">{v}</div></div>')


def card_html(d):
    fg, lc = d["fg"], d["label"]
    logo = d["logo"] + (d["logo_extra"] or "") + (
        f'<span class="logotext" style="color:{fg}">{d["logo_text"]}</span>' if d["logo_text"] else "")
    hdr = "".join(field(l, v, "right", fg, lc) for l, v in d["header"])
    prim = ""
    if d["primary"]:
        prim = (f'<div class="prim"><div class="v" style="color:{fg}">{d["primary"][1]}</div>'
                f'<div class="l" style="color:{lc}">{d["primary"][0]}</div></div>')
    row = "".join(field(l, v, a, fg, lc) for l, v, a in d["fields"])
    qr = qr_svg(f"WALLET-{d['brand'].upper().replace(' ', '')}-CUST-7F3K9Q2M")
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>
<div class="top"><span>Done</span><span class="mid">{d['id']} · {d['name'].upper()}</span><span class="more">···</span></div>
<div class="card" style="background:{d['bg']}">
  <div class="hdr"><div class="logo">{logo}</div><div class="hf">{hdr}</div></div>
  <div class="strip">{d['strip']}{prim}</div>
  <div class="row">{row}</div>
  <div class="bc"><div class="bcbox">{qr}<div class="alt">{d['qr_alt']}</div></div></div>
</div>
<div class="cap"><b>PLACEHOLDER</b> logo, colours &amp; photo · not real {d["brand"]} assets</div>
</body></html>"""


# ---------- Google Wallet maps ----------
GCSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:390px;height:500px;overflow:hidden}
body{font-family:-apple-system,system-ui,sans-serif;background:#F1F3F4;color:#202124;-webkit-font-smoothing:antialiased;padding:12px 12px}
h1{font-size:12px;font-weight:700;margin-bottom:2px}
.sub{font-size:8px;color:#5f6368;margin-bottom:9px}
.wrap{display:flex;gap:10px}
.g{width:178px;border-radius:16px;overflow:hidden;flex:none;box-shadow:0 2px 8px rgba(0,0,0,.18)}
.g .top{padding:11px 12px 6px 12px;display:flex;align-items:center;gap:7px}
.g .lg{width:22px;height:22px;border-radius:11px;overflow:hidden;flex:none}
.g .lg svg{width:22px;height:22px}
.g .iss{font-size:9px;opacity:.9}
.g .prog{font-size:15px;font-weight:500;padding:4px 12px 8px 12px}
.g .r3{display:flex;justify-content:space-between;padding:4px 12px}
.g .k{font-size:7px;opacity:.8;text-transform:uppercase;letter-spacing:.3px}
.g .val{font-size:13px}
.g .bc{display:flex;justify-content:center;padding:9px 0 9px 0}
.g .bcb{background:#fff;border-radius:7px;padding:6px 6px 3px 6px;text-align:center}
.g .bcb svg{width:84px;height:84px;display:block}
.g .bcb div{font-size:7px;color:#000;margin-top:2px}
.g .hero{line-height:0}
.g .hero svg{width:178px;height:58px}
.map{flex:1;min-width:0;font-size:7.6px;line-height:1.3}
.map div{padding:4px 6px;background:#fff;border-radius:6px;margin-bottom:4px;border-left:3px solid #1a73e8}
.map b{font-family:Menlo,monospace;font-size:6.9px;word-break:break-word;color:#1a73e8;font-weight:600}
.cap{position:absolute;left:0;right:0;bottom:6px;text-align:center;color:#5f6368;font-size:7.5px}
.cap b{color:#d93025}
"""


def google_html(brand, bg, light_text, logo_svg, issuer, program, rows, points, hero, line, apple_ids):
    col = "#fff" if light_text else "#202124"
    r3 = "".join(f'<div><div class="k">{k}</div><div class="val">{v}</div></div>' for k, v in rows)
    qr = qr_svg(f"WALLET-{brand.upper().replace(' ', '')}-CUST-7F3K9Q2M")
    m = [
        ("Logo (circle crop)", "class.programLogo", "logo"),
        ("Shop name", "class.localizedIssuerName", "logoText"),
        ("Card title", "class.localizedProgramName", "-"),
        ("HAD · TICKET · TO FREE", "object.textModulesData ×3 in one row (class cardTemplateOverride)", "headerFields ×3"),
        ("Stamps 2/8", "object.loyaltyPoints (balance.string)", "primaryField or STAMPS field"),
        (line, "object.secondaryLoyaltyPoints, or in the hero image", "field label or strip"),
        ("QR + 'Scan'", "object.barcode (QR_CODE) + alternateText", "barcodes[0] + altText"),
        ("Stamp row picture", "object.heroImage, re-rendered per stamp count", "strip.png"),
        ("Colour", "class.hexBackgroundColor (text colour is automatic)", "backgroundColor"),
    ]
    mp = "".join(f"<div><span>{a}</span> → <b>{b}</b><br><span style='color:#5f6368'>Apple: {c}</span></div>" for a, b, c in m)
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{GCSS}</style></head><body>
<h1>{brand} · Google Wallet mapping (loyalty card)</h1>
<div class="sub">Same data as the Apple storeCard. Google uses fixed fonts and one background colour, so the red line and stamps move into fields or the hero image.</div>
<div class="wrap">
 <div class="g" style="background:{bg};color:{col}">
  <div class="top"><div class="lg">{logo_svg}</div><div class="iss">{issuer}</div></div>
  <div class="prog">{program}</div>
  <div class="r3">{r3}</div>
  <div class="r3"><div><div class="k">Stamps</div><div class="val">{points}</div></div><div style="text-align:right"><div class="k">Next reward</div><div class="val" style="font-size:9px;padding-top:3px">{line}</div></div></div>
  <div class="bc"><div class="bcb">{qr}<div>Scan</div></div></div>
  <div class="hero">{hero}</div>
 </div>
 <div class="map">{mp}</div>
</div>
<div class="cap"><b>PLACEHOLDER</b> logo, colours &amp; art · mock of Google Wallet's loyalty layout</div>
</body></html>"""


def shoot(html, png, w, h):
    os.makedirs(BUILD, exist_ok=True)
    src = os.path.join(BUILD, os.path.basename(png).replace(".png", ".html"))
    with open(src, "w") as f:
        f.write(html)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    f"--force-device-scale-factor={SCALE}", f"--window-size={w},{h}",
                    f"--screenshot={png}", "file://" + src],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(png)


if __name__ == "__main__":
    for d in DESIGNS:
        shoot(card_html(d), os.path.join(OUT, d["file"]), 390, 551)
    shoot(google_html("Luluz", "#2A4226", True, logo_luluz("#B5D36E", "#2A4226", "#2A4226"),
                      "Luluz · Piața Amzei", "Matcha stamps",
                      LULUZ_HDR, "2 / 8", strip_L2().replace('viewBox="0 0 375 144"', 'viewBox="0 0 375 144" preserveAspectRatio="xMaxYMid slice"'),
                      "6 more to a free matcha", None),
                 os.path.join(OUT, "google-luluz-map.png"), 390, 500)
    shoot(google_html("SNAQ Bar", "#151515", True, logo_snaq("#FFD23F", "#151515", "#151515"),
                      "SNAQ Bar · Bucharest", "Burger stamps",
                      SNAQ_HDR, "3 / 8", strip_S2().replace('viewBox="0 0 375 144"', 'viewBox="0 0 375 144" preserveAspectRatio="xMaxYMid slice"'),
                      "5 more to a free burger", None),
                 os.path.join(OUT, "google-snaq-map.png"), 390, 500)
