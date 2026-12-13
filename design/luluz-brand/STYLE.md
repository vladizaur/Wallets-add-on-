# lulu.z — brand style for the Wallet card

Sources (not in git, kept in the scratch folder `brand/luluz/`):
- **SG** = `style-guide.pdf` (19 pages)
- **BIS** = `brand-identity-strategy.pdf` (39 pages)

Each fact below gives its page as SG p.N or BIS p.N.

## 1. Spelling

| Where | Write it as | Source |
|---|---|---|
| Logo | **LULU.Z**, with a paw print in place of the dot | SG p.1, p.3 |
| Running text | **lulu.z** (lower case, with the dot) | BIS: used 55 times in body text |
| Start of a sentence | **Lulu.z** | BIS p.1, 3, 8, 32, 33 |
| All-caps labels | **LULU.Z** | BIS running headers |

- The Romanian body text of the style guide writes "LULUZ" with no dot. That is a typing shortcut, so don't copy it.
- **On the card:** the brand name is "lulu.z" and labels are "ITEMS FROM LULU.Z". The logo image carries the paw dot.

## 2. Colours (SG p.14)

| Name | Hex | RGB | Role |
|---|---|---|---|
| Dark Spruce | `#1b5632` | 27, 86, 50 | Intense. Base colour, text on light grounds |
| Celadon | `#8ecb97` | 142, 203, 151 | Mid green, accents |
| Tea Green | `#cefac8` | 206, 250, 200 | Light green ground |
| Honeydew | `#ebf6ec` | 235, 246, 236 | Lightest ground |
| Cotton Rose | `#f3c2bc` | 243, 194, 188 | Warm accent, contrast |

CMYK values for print are on SG p.14.

**Rules:**
- Greens are the base. Light tones bring light, and the warm rose brings contrast (SG p.13).
- Always pair one intense colour with a lighter one. Never put two intense colours together, or two pastels together (SG p.15).
- Pairs that work on the card:
  - spruce with honeydew, tea green or rose;
  - celadon on spruce.

## 3. Fonts (SG p.11–12)

| Use | Brand font | Free? | Free stand-in used in the mockups |
|---|---|---|---|
| Primary / body | **Urbanist** | Yes (Google Fonts) | — |
| Titles | **TAN Meringue** | No (paid) | **Fraunces**, SOFT 100 (Google Fonts) |
| Titles, second option | **Brown Sugar** | No (paid) | **Bodoni Moda** (Google Fonts) |
| Highlight / call to action | **California Dreamer Sans** | No (paid) | **Josefin Sans**, upper case, tracked (Google Fonts) |
| Japanese | **小塚ゴシック Pr6N** (Kozuka Gothic) | No (Adobe) | **Noto Sans JP** (Google Fonts) |

**Wallet limits:**
- Text fields can only use Apple's system font. Any brand lettering must be drawn into the **strip image**.
- If lulu.z gives us the paid font files, the strip renderer can use them in place of the stand-ins.

## 4. Logo

**System (SG p.2):**
- The typographic wordmark is the **primary** logo.
- The mascot logo is **secondary**, for relaxed or decorative uses. It is a line-art terrier head.

**Approved colourways:**

| Background | Version | Source |
|---|---|---|
| Dark (spruce) | **white** wordmark | SG p.3 |
| Dark green | **celadon** wordmark | SG p.4 |
| Celadon | **spruce** wordmark | SG p.4 |
| Honeydew | **cotton rose** wordmark | SG p.4 |
| Tea green | **spruce** wordmark | SG p.4 |
| Dark | **white** mascot | SG p.5 |
| Light (honeydew) | **spruce** line-art mascot | SG p.5 |

**Size and space:**
- Clear space is **¼ X** on every side, where X is the logo's height (SG p.7).
- The minimum size is **32 px / 2 cm** for both the wordmark and the mascot (SG p.7).
- On Wallet this means:
  - the logo slot is 160 × 50 pt;
  - draw the wordmark at least 32 px high in the @2x/@3x images;
  - keep its padding inside the image.

**Don't (SG p.6):**
- recolour it outside the approved versions;
- rotate or stretch it;
- change its opacity;
- add shadows or other elements;
- move its parts.

Also avoid busy or low-contrast backgrounds. Put the logo on a photo only over a clean, simple area (SG p.8–9).

**Extracted logo files** (transparent PNGs taken from the vector pages at 4800 px):
- `assets/luluz-wordmark-white.png`: for dark grounds (SG p.3)
- `assets/luluz-wordmark-spruce.png`: for light grounds (SG p.4)
- `assets/luluz-mascot-white.png`: for dark grounds (SG p.5)
- `assets/luluz-mascot-spruce.png`: for light grounds (SG p.5)

## 5. Patterns and imagery

The brand defines **no repeat pattern** (BIS has none).

Recurring motifs:
- **Green subway-tile wall**: the shop interior (SG p.1, p.16–18). Design 3 is built on it.
- **Paw print**: the dot in the wordmark (SG p.1, p.3). Used as the stamp mark in all three designs.
- **The mascot head**: line art (SG p.5).
- Photos of matcha close-ups, iced matcha in a clear cup with the mascot, a green glass sign box and a steel tray (SG p.16–18, BIS p.38).

## 6. Tone of voice (BIS)

- **Voice:** "Calm. Present. Assured." (BIS p.24).
- **Personality:** a calm, assured woman in her mid-twenties. Unpretentious, quietly ironic (BIS p.23–24).
- **Do:** be clear and intentional, teach by showing, no drama (BIS p.25).
- **Don't:**
  - talk down;
  - over-aestheticise;
  - promise "healing" or a "reset";
  - treat matcha as a trend (BIS p.25, 28).
- **Brand lines:**
  - "Matcha is a ritual, not a trend" (BIS p.3)
  - "Transforming care into a ritual." (BIS p.4)
  - "Made with care. Lived as a ritual." (BIS p.14)
  - Essence: 心を込めて, "with heart" (BIS p.4, 14)
  - "Trend-tested, not trend-driven" (BIS p.12)
- **Language:** Romanian mixed with English. The audience is 20–35 and active on Instagram and TikTok (BIS p.18).
- **Gaps:** the mascot has no name, and the strategy says nothing about loyalty, so the card lines below are ours. They follow the tone rules above.

## 7. Card lines (on-brand)

- "3 more to a free matcha"
- "Your ritual, counted."
- "45 items from lulu.z, so far"
- "Made with care · 8 seals = 1 matcha"
- "Matcha, not a trend"
- "Scan at the counter"
- In Romanian, if wanted: "Încă 3 până la un matcha gratuit"

Keep lines short and plain, with no exclamation marks and no hype.

## 8. The three card designs

All three show the same three numbers:
- **total items ever bought from lulu.z**: big, top left;
- **items on this ticket**;
- **seals left to the reward**.

The seal row redraws for an **8 or 10 goal**.

Every number also sits in a text field, so screen readers can read it.

| # | Name | Card colours (bg / fg / label) | Logo | Strip |
|---|---|---|---|---|
| 1 | **Spruce Ritual** | spruce / honeydew / celadon | white wordmark | Spruce gradient. "Your ritual, counted." in the title font. One row of paw seals: tea fill = done, dashed celadon ring = to go, rose "FREE" = reward |
| 2 | **Honeydew Kokoro** | honeydew / spruce / spruce | spruce wordmark | Tea-green strip. Big "45" drawn in the title font. Spruce mascot on the right. "Made with care · N seals = 1 matcha". Spruce seal rings, ending in a rose paw seal |
| 3 | **Tile Wall** | rose / spruce / spruce | spruce wordmark | Left part plain rose, under the primary number. Right part a celadon subway-tile wall with 2 rows of tiles: spruce tile with a paw = done, honeydew numbered tile = to go, rose "FREE" = reward |

**Wallet fields used:**

| Field | Content |
|---|---|
| `headerFields` | TICKET (items on this ticket), LEFT (seals to go) |
| `primaryFields` | ITEMS FROM LULU.Z = lifetime count. Designs 1 and 3 |
| `secondaryFields` | "N MORE TO A FREE MATCHA" = "x of goal seals", plus MEMBER (design 1), ITEMS FROM LULU.Z (design 2) or LAST VISIT (design 3) |
| `barcode` | QR, with altText "Scan at the counter" |

Design 2 has no primary field: its lifetime number is drawn into the strip, and a secondary field repeats it.

**Example numbers:** lifetime 45, ticket 3, 5 seals filled. 45 = 5×8 + 5 = 4×10 + 5, so both goals add up.

**Files:**
- Pictures: `luluz-brand-{1,2,3}-{8,10}.png`
- Script: `src/make_luluz_brand.py`, rendered with headless Chrome. Needs the `qrcode` Python package and network access to Google Fonts. Its scratch HTML goes to `src/build/`, which git ignores.
