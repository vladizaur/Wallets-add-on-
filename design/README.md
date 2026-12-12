# WALLET card looks (stage 1, G1)

6 Apple Wallet **storeCard** designs (920x1300 PNG, iPhone scale) + 2 Google Wallet maps.
All logos, colours and photos are **placeholders** (marked on each picture). Example data: Luluz 23 had / 3 on this ticket (2 matcha + 1 cookie) / 2 of 8 stamps; SNAQ 11 / 4 / 3 of 8.
Rebuild: `pip install qrcode` then `python design/src/make_cards.py` (uses Google Chrome headless).

Same in all 6: **logo** = placeholder square mark (top left) · **headerFields** ×3 = HAD (items had in total) · TICKET (items on this ticket) · TO FREE (stamps to the bonus) · **barcodes[0]** = QR with **altText** · **backgroundColor / foregroundColor (values) / labelColor (all labels)**.
Wallet draws field text only in the system font with one value colour and one label colour, so every monospace text, stamp, photo and extra colour sits inside the **strip** image (375x144 pt), which the server re-renders per stamp count (9 versions per design).

| Design | File | Idea | Where each element lives |
|---|---|---|---|
| L1 Amzei Cream | `luluz-1-amzei-cream.png` | Closest to Michael's Bagel: cream card, matcha photo, red mono line, 8 green dots | Name "LULUZ MATCHA" in mono = part of **logo** image · photo + "6 MORE STAMPS TO A FREE MATCHA" + 8 dots = **strip** · MEMBER / STAMPS 2 of 8 / SHOP = **secondaryFields + auxiliaryFields** |
| L2 Matcha Field | `luluz-2-matcha-field.png` | Dark matcha green, big "2/8", 8 leaf stamps that light up | "Luluz" = **logoText** · "2/8 STAMPS" = **primaryField** over the strip · leaf stamps = **strip** · "6 MORE TO A FREE MATCHA / Free at 8" = **secondaryField** (label/value) · MEMBER = **auxiliaryField** |
| L3 Hanko Seals | `luluz-3-hanko-seals.png` | Light washi paper, 8 numbered boxes get a red round seal per stamp | "LULUZ" = **logoText** · mono title line + boxes + seals = **strip** · "6 MORE TO A FREE MATCHA / 2 seals so far" = **secondaryField** · LAST VISIT = **auxiliaryField** |
| S1 Diner Classic | `snaq-1-diner-classic.png` | Michael's Bagel layout in diner colours: cream, burger photo on mustard, ketchup-red mono line, 8 black dots | "SNAQ BAR" mono = part of **logo** image · photo + "5 MORE STAMPS TO A FREE BURGER" + dots = **strip** · MEMBER / STAMPS / BAR = **secondary + auxiliaryFields** |
| S2 Night Bar | `snaq-2-night-bar.png` | Black card, mustard values, hot-orange labels, big "3/8", 8 burgers light up | "SNAQ BAR" = **logoText** · "3/8 BURGERS" = **primaryField** · burger icons = **strip** · "5 MORE TO A FREE BURGER / Free at 8" = **secondaryField** · MEMBER = **auxiliaryField** |
| S3 Punch Card | `snaq-3-punch-card.png` | Loud mustard paper punch ticket: checker band, 8 punch holes, red labels | "SNAQ" = **logoText** · checker band, mono title, punch holes = **strip** · "5 MORE TO A FREE BURGER / 3 punched" = **secondaryField** · LAST VISIT = **auxiliaryField** |
| Google map Luluz | `google-luluz-map.png` | Same data on a Google Wallet loyalty card | logo = programLogo · name = localizedIssuerName · HAD/TICKET/TO FREE = 3 textModulesData in one row (cardTemplateOverride) · stamps = loyaltyPoints · "6 more…" = secondaryLoyaltyPoints or hero · stamp picture = heroImage · QR = barcode + alternateText · colour = hexBackgroundColor |
| Google map SNAQ | `google-snaq-map.png` | Same, SNAQ Bar | as above |

Notes for stages 4-5: header labels take labelColor too (so in L1/S1 they are red, as drawn). With 3 headerFields the logo + logoText space is narrow: keep logoText short or put the name in the logo image (L1, S1). Google has no label colour and picks text colour itself.
