# WALLET · stage 1 · card looks

Six Apple Wallet **storeCard** designs (3 per brand) at phone size, 920×1300 px, plus one Google Wallet mapping picture per brand.
**All logos, colours and photos are placeholders** (each picture is marked so). No real brand assets were used.

Sample state shown: Luluz has 23 items in total, 3 on this ticket and 2 of 8 stamps, so 6 more to a free matcha. SNAQ Bar has 41 items in total, 4 on this ticket and 3 of 8 stamps, so 5 more to a free burger.

## The real Wallet parts these designs use (and nothing else)
- **Apple storeCard:**
  - `logo` image, top-left; it can carry a monospace wordmark.
  - `logoText` (always SF font).
  - `headerFields`, top-right.
  - `strip` image, 375×123 pt with a square barcode. Stamps, the "N MORE" line and counters can be drawn into it, and it is regenerated on every pass update.
  - `primaryFields`, big text over the strip.
  - `secondaryFields` + `auxiliaryFields`, one row under the strip.
  - `barcode`: a QR with `altText`.
  - 3 colours: `backgroundColor`, `foregroundColor`, `labelColor`.
- **Why the counters are not literally top-left:** in Wallet the top-left slot is only the logo. Each design solves this a different way: header fields, a big primary number, or counters drawn into the strip.
- **Monospace** text appears only inside images (the logo and the strip). Field text is always SF Pro.

## Luluz (matcha)
| File | Idea | Where each element sits |
|---|---|---|
| [luluz-1-classic.png](luluz-1-classic.png) | Bagel-card classic: cream card with a mono wordmark, a photo band and a dot row. | Logo + name: `logo` image (LULUZ mono wordmark). Counters: `headerFields` HAD 23 / TICKET 3 / TO BONUS 6. Strip: photo band + mono "6 MORE TO A FREE MATCHA" + 8 dots (2 filled), all in the `strip` image. QR: `barcode` + `altText`. Colours: bg #F3EEDC. |
| [luluz-2-bignumber.png](luluz-2-bignumber.png) | Big number: dark matcha card where lifetime items is the hero number. | Logo + name: `logo` + `logoText` "Luluz". Total: `primaryFields` "23 · ITEMS HAD AT LULUZ" over the strip. Stamps: `headerFields` STAMPS 2/8. Strip: dark matcha photo + 8 cup stamps. This ticket + "6 more to a free matcha": `secondaryFields`. QR: `barcode` + `altText` "Scan · #0042". |
| [luluz-3-board.png](luluz-3-board.png) | Counter board: the three counters are tiles at the top-left of the strip, with leaf stamps under them. | Logo + name: `logo` + `logoText` "Luluz Matcha". `headerFields` PIAȚA AMZEI / Club. Counters 23 / 3 / 6 + circle photo + 8 leaf stamps: all drawn in the `strip` image. Reward line + member number: `secondaryFields`. QR: `barcode`. Note: VoiceOver cannot read the drawn counters, and Wallet sends no change alert for them. |

## SNAQ Bar (burgers & snacks)
| File | Idea | Where each element sits |
|---|---|---|
| [snaq-1-classic.png](snaq-1-classic.png) | Bagel-card classic in diner colours: cream card with red labels and a mustard halftone food band. | Logo + name: `logo` image (SNAQ mono wordmark). Counters: `headerFields` HAD 41 / TICKET 4 / TO BONUS 5, with red `labelColor`. Strip: fries/burger/soda band + red mono "5 MORE TO A FREE BURGER" + 8 dots (3 filled), in the `strip` image. QR: `barcode` + `altText`. |
| [snaq-2-bignumber.png](snaq-2-bignumber.png) | Big number: black card with mustard text, where lifetime items is the hero number. | Logo + name: `logo` + `logoText`. Total: `primaryFields` "41 · ITEMS HAD AT SNAQ". Stamps: `headerFields` STAMPS 3/8. Strip: grill photo + 8 mini-burger stamps. This ticket + "5 more to a free burger": `secondaryFields`. QR: `barcode`. Colours: bg #111111, fg #FFC21A. |
| [snaq-3-board.png](snaq-3-board.png) | Counter board: red card, a yellow board strip with counter tiles at the top-left and "S" stamps. | Logo + name: `logo` + `logoText` "SNAQ BAR". `headerFields` BURGERS / & SNAQS. Counters 41 / 4 / 5 + burger circle + 8 S stamps: all in the `strip` image. Reward line + member number: `secondaryFields`. QR: `barcode`. Same accessibility note as luluz-3. |

## Google Wallet mapping
[luluz-google.png](luluz-google.png) and [snaq-google.png](snaq-google.png) show the classic layout as a Google **loyalty** card:
- `programLogo` (cropped to a circle) + `issuerName`
- `programName` as the title
- `loyaltyPoints` (stamps) + `secondaryLoyaltyPoints` (items had)
- `textModulesData` in a row via `cardTemplateOverride` (this ticket, next reward)
- `barcode` QR + `alternateText`
- `heroImage` 1032×336 px, the same 3:1 art as the Apple strip, with the stamps drawn in

Google limits: one `hexBackgroundColor` only; Google picks the text colour and font; the hero image sits at the bottom. The other two designs map the same way, and design 3 would put its counter tiles in the hero image.

## Rebuild
`design/src/build.py` draws every picture as HTML/SVG and screenshots it with headless Google Chrome. It needs Python with `segno` (for the QR codes) and Chrome at its standard macOS path. Its temp files and Chrome profile are removed after each run.

```bash
python3 -m venv /tmp/v && /tmp/v/bin/pip install segno && /tmp/v/bin/python design/src/build.py
```

The QR values are samples (`LULUZ-C0042-7F3A`, `SNAQ-C0117-2B9E`). The real pass format is set in a later stage.
