# SNAQ Bar: wallet stamp card

- **Shop:** burgers and snacks, Bucharest. The real address is still needed; the coordinates (44.4378, 26.0969) are a placeholder.
- **Card design:** ![chosen card](card-chosen-counter-board.png)
- **Reward:** 8 stamps → free burger (a placeholder until the shop confirms).
- **What counts as a stamp:** Classic burger, Cheeseburger, Chicken burger. Fries and a Soft drink are counted as items but give no stamp.
- **Counters on the card:** total items ever bought from SNAQ, items on this ticket, stamps left to the reward.
- **Nearby message (100 m):** "Hungry? Grab a burger at SNAQ Bar"
- **Pages** (on the live site):
  - `/join/snaq`: customer sign-up
  - `/staff/snaq`: staff scan and stamp (needs the staff PIN)
  - `/dashboard/snaq`: owner stats and a message to all cards (needs the owner PIN)
- **Other designs we looked at:** [options/](options/)
- **Shop data:** the `snaq` rows in [../../supabase/seed.sql](../../supabase/seed.sql)
