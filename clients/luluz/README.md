# Luluz: wallet stamp card

- **Shop:** matcha place, Piața Amzei, Bucharest (44.4447, 26.0975)
- **Card design:** ![chosen card](card-chosen-hanko-seals.png)
  A restyle from the official brand guide is in progress. The brand PDFs are not stored in this repo.
- **Reward:** 8 stamps → free matcha (a placeholder until the shop confirms). The owner will be able to change the goal (4–12) from the dashboard.
- **What counts as a stamp:** Matcha latte, Iced matcha, Strawberry matcha. A Cookie is counted as an item but gives no stamp.
- **Counters on the card:** total items ever bought from Luluz, items on this ticket, stamps left to the reward.
- **Nearby message (100 m):** "Come try a matcha at Luluz"
- **Pages** (on the live site):
  - `/join/luluz`: customer sign-up
  - `/staff/luluz`: staff scan and stamp (needs the staff PIN)
  - `/dashboard/luluz`: owner stats and a message to all cards (needs the owner PIN)
- **Other designs we looked at:** [options/](options/)
- **Shop data:** the `luluz` rows in [../../supabase/seed.sql](../../supabase/seed.sql)
