# lulu.z: wallet stamp card

- **Shop:** matcha place, Piața Amzei, Bucharest (44.4447, 26.0975)
- **Card design:** ![chosen card](card-chosen-hanko-seals.png)
  New designs in the official brand style (pick pending): [brand-options/](brand-options/). Brand summary: [brand-style.md](brand-style.md). The brand PDFs themselves are not in this repo.
- **Reward:** 8 stamps → free matcha (a placeholder until the shop confirms). The owner changes the goal (4–12) and the reward text in `/dashboard/luluz`.
- **What counts as a stamp:** Matcha latte, Iced matcha, Strawberry matcha. A Cookie is counted as an item but gives no stamp.
- **Counters on the card:** total items ever bought from Luluz, items on this ticket, stamps left to the reward.
- **Nearby message (100 m):** "Come try a matcha at Luluz"
- **Pages** (on the live site):
  - `/join/luluz`: customer sign-up
  - `/staff/luluz`: staff scan and stamp (needs the staff PIN)
  - `/dashboard/luluz`: owner stats and a message to all cards (needs the owner PIN)
- **Other designs we looked at:** [options/](options/)
- **Shop data:** the `luluz` rows in [../../supabase/seed.sql](../../supabase/seed.sql)
