# WALLET goal plan (2026-12-12)
Digital stamp cards in Apple Wallet + Google Wallet for Luluz (matcha, Amzei) and SNAQ Bar, like Michael's Bagel.

## In the user's words
- "I want to make that for Lulu's and for another business called Snack Bar, SNAQ Bar ... Lulu's is the matcha place in Amzei that got really popular"
- "i aslo want 100m around the location to have a notification that doest go off and says to come try a match / a burger r whatever is a t snaq"
- "and then also counter os products baught on that same ticket"
- "it need to look nice, chechk the screenshot againf and imaggine top left a counter of how much you had from them, iterm counter, and how many point till the bonus is applied."
- "use strong spares, i need it done pretty quick"
- "also research for sites and people doing this, to see the competitoin in romania and maybe gig improvisation to make extrz cash"

Read as: "doest go off" = "goes off" (shows when you are within 100 m).

## Golden asks
One command runs the machine-checkable ones: `npm run golden` (G2-G9, G11) against a given URL.
| # | What I really do | What must happen | Checked by | Pass? |
|---|---|---|---|---|
| G1 | Look at 3 card designs per brand in the main chat and pick one | Pictures shown; card has top counters: items had from them, items on this ticket, points to reward; stamp row; QR | user's pick, written here | |
| G2 | Open Luluz sign-up page, type test name + email, tick consent, tap Add to Apple Wallet | customer row in Supabase; a .pkpass downloads and its signature checks out | DB row + signature check output; real iPhone open = user | |
| G3 | Staff scanner: scan test customer's QR, pick 2 matcha + 1 cookie, save | one ticket row holding 3 items; stamps +2 (only matcha counts) | DB rows shown | |
| G4 | Right after G3, look at the Apple pass | updated pass shows items had = 3, this ticket = 3, "6 more to a free matcha"; Apple push sent (log status 200) | pass JSON + push log; card changing on iPhone = user | |
| G5 | Same as G2-G4 with Add to Google Wallet | Google loyalty object shows the same numbers after the ticket | Google API GET output | |
| G6 | Be within 100 m of Luluz / SNAQ | pass holds the shop's coordinates, max 100 m, text "Come try a matcha" / SNAQ text | pass JSON shown; lock-screen pop near the shop = user only (iOS decides when) | |
| G7 | Reach 8 stamps, staff taps Redeem | card says free item ready, then stamps go to 0, items-had keeps counting; redemption row | DB + pass JSON | |
| G8 | Do G2-G4 on SNAQ Bar | SNAQ-branded card, own products and rule; SNAQ staff PIN can't see Luluz customers | pass JSON + refused request | |
| G9 | Run G2-G8 on the live Vercel URL, then remove test data | all pass live; test rows gone | `npm run golden <url>` output | |
| G10 | Open the research link | at least 8 competitors selling to Romania (prices, links), plus a gig plan with a price list | private artifact link shown | |
| G11 | Owner opens dashboard | customers, tickets today, items per product, rewards given | page text shown | |

## Stages
| # | What | Golden asks | Files | Waits on | Status | Tokens |
|---|---|---|---|---|---|---|
| 1 | Card looks: 3 designs per brand as pictures, user picks | G1 | design/ | brand assets (placeholders ok) | waiting | |
| 2 | Research: Romanian competition, prices, gig plan; check current iOS/Google rules for location pop-ups | G10 (+ facts for G6) | research/ | none, side by side with 1 | waiting | |
| 3 | Core: Supabase tables, sign-up page, staff scanner with many products per ticket, rewards, web fallback card | G3, G7 (web), G8 (data) | app/, supabase/ | none | waiting | |
| 4 | Apple Wallet: signed pass, update service, push, 100 m location | G2, G4, G6, G7 | app/wallet/apple/ | 1, 3, Apple certificate | waiting | |
| 5 | Google Wallet: loyalty class/object, updates, location | G5, G6 | app/wallet/google/ | 1, 3, Google issuer account; side by side with 4 | waiting | |
| 6 | Owner dashboard, both brands set up, deploy to Vercel, live run of all asks | G8, G9, G11 | app/dashboard/, scripts/golden | 4, 5 | waiting | |

## Cost
Estimate: a guess (only one past plan, no tokens per stage recorded). About 40-120M tokens in all: ~17 builder/fix chats at 2-6M each plus 15 spares at ~50k to open. Past guesses came out 2-3x low: expect the upper half.
Hand-off size: 200k, because it is a normal linked web build and helpers do the heavy reading.
Chats: 1 main + 2 builders now (stages 1 and 2) + 15 spares now, all Opus 5.5; up to ~18 sub-chats in all (6 stages x 3).

## Yes sheet
| Item | Today | After |
|---|---|---|
| git init | this folder is not a git repo | git repo here, so each chat gets its own worktree |
| Start chats | none | 17 chats started in worktrees (2 builders + 15 spares, Opus 5.5), topped up to 18 in all |
| Message / rename chats | - | main chat hands stages and handoffs to spares; this chat `GOAL · WALLET`, others `WALLET <n> · <job>` |
| Archive chats | - | finished chats archived after their work is merged (never deleted) |
| Main chat compact setting | default | `autoCompactWindow: 180000` in this folder's .claude/settings.local.json |
| Merge | - | finished stage branches merged into local main (no remote, nothing pushed) |
| Supabase | no project | one free-tier project "wallet-loyalty" (any cost is asked at the moment) |
| Vercel | no project | one project, deployed to a vercel.app URL |
| Wallet test pushes | - | Apple pushes and Google API updates to test passes only |
| Research page | - | published as a private artifact, link shown |
Answer, word for word: "Yes to all"
Never here: money (Apple Developer $99), passwords and keys (certificates go into .env by you), permission edits, permanent deletes, contacting Luluz or SNAQ Bar.

## Chats
| Name | Id | Job | Branch | State |
|---|---|---|---|---|

## Added on the way
| The user's words | Where it goes | Done? |
|---|---|---|

## Needs the user
- Apple Developer account ($99/year, approval can take 1-2 days): start now, it blocks stage 4.
- Google Pay & Wallet Console issuer account (free): blocks stage 5.
- Logos, colours, a photo per brand (placeholders until then); exact SNAQ Bar address; reward rules (e.g. 8 matcha -> 1 free; which products count); spelling "Luluz" or "Lulu's".

## Score log
2026-12-12: 0/11 golden asks pass, plan only.
