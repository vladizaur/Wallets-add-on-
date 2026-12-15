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
| G1 | Look at 3 card designs per brand in the main chat and pick one | Pictures shown; card has top counters: items had from them, items on this ticket, points to reward; stamp row; QR | user's pick, written here | PASS: Luluz A3 Hanko Seals, SNAQ B3 Counter Board (design/CHOSEN.md) |
| G2 | Open Luluz sign-up page, type test name + email, tick consent, tap Add to Apple Wallet | customer row in Supabase; a .pkpass downloads and its signature checks out | DB row + signature check output; real iPhone open = user | |
| G3 | Staff scanner: scan test customer's QR, pick 2 matcha + 1 cookie, save | one ticket row holding 3 items; stamps +2 (only matcha counts) | DB rows shown | PASS locally 6/6 (stage 3); camera scan untested, live run in G9 |
| G4 | Right after G3, look at the Apple pass | updated pass shows items had = 3, this ticket = 3, "6 more to a free matcha"; Apple push sent (log status 200) | pass JSON + push log; card changing on iPhone = user | |
| G5 | Same as G2-G4 with Add to Google Wallet | Google loyalty object shows the same numbers after the ticket | Google API GET output | |
| G6 | Be within 100 m of Luluz / SNAQ | pass holds the shop's coordinates, max 100 m, text "Come try a matcha" / SNAQ text | pass JSON shown; lock-screen pop near the shop = user only (iOS decides when) | |
| G7 | Reach 8 stamps, staff taps Redeem | card says free item ready, then stamps go to 0, items-had keeps counting; redemption row | DB + pass JSON | |
| G8 | Do G2-G4 on SNAQ Bar | SNAQ-branded card, own products and rule; SNAQ staff PIN can't see Luluz customers | pass JSON + refused request | |
| G9 | Run G2-G8 on the live Vercel URL, then remove test data | all pass live; test rows gone | `npm run golden <url>` output | |
| G10 | Open the research link | at least 8 competitors selling to Romania (prices, links), plus a gig plan with a price list | private artifact link shown | PASS: 13 competitors, gig plan; https://claude.ai/artifact/3kVLhHuYrLgtLfq5Es9Vco |
| G11 | Owner opens dashboard | customers, tickets today, items per product, rewards given | page text shown | |

## Stages
| # | What | Golden asks | Files | Waits on | Status | Tokens |
|---|---|---|---|---|---|---|
| 1 | Card looks: 3 designs per brand as pictures, user picks | G1 | design/ | brand assets (placeholders ok) | done: user picked A3 (Luluz) + B3 (SNAQ), merged a43bd28 | |
| 2 | Research: Romanian competition, prices, gig plan; check current iOS/Google rules for location pop-ups | G10 (+ facts for G6) | research/ | none, side by side with 1 | done, merged 2f474f8 | |
| 3 | Core: Supabase tables, sign-up page, staff scanner with many products per ticket, rewards, web fallback card | G3, G7 (web), G8 (data) | app/, supabase/ | none | done, merged 0a94063 (G3, G7 web 11/11, G8 data 20/20 locally) | |
| 4 | Apple Wallet: signed pass, update service, push, 100 m location | G2, G4, G6, G7 | app/wallet/apple/ | 1, 3, Apple certificate | done with test cert + mock APNs, merged 482c96c (G2 12/12, G4 15/15, G6 4/4, G7 7/7 locally) | |
| 5 | Google Wallet: loyalty class/object, updates, location | G5, G6 | app/wallet/google/ | 1, 3, Google issuer account; side by side with 4 | done with mock API (G5 15/15, G6 6/6 locally); branch claude/wallet-9-spare-d1163d merged by WALLET 10 | |
| 6 | Owner dashboard, both brands set up, deploy to Vercel, live run of all asks | G8, G9, G11 | app/dashboard/, scripts/golden | 4, 5 | built, merged ea54d98 (full local golden passes, G11 20/20); deploy + live run left | |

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
| GOAL · WALLET | this chat | main | main | running |
| WALLET 1 · card looks | local_f17aa449-d5c4-414c-8242-e52feb451502 | stage 1 (duplicate, user restarted) | claude/wallet-1-looks-3bcc70 | copied into design/set-b, archived |
| WALLET 2 · competitor research | local_ba0faa2d-0f13-4628-b305-2a2bac6d282e | stage 2 (duplicate, user restarted) | claude/wallet-2-research-f52dba | alternative report, not merged, idle |
| WALLET {n} · spare (never started) | local_820a635e-35c0-48db-ac1d-66789d4cd425 | spare | wallet-3-spare | waiting |
| WALLET {n} · spare (never started) | local_cc479f70-a537-43c5-bca6-9676f9514b03 | spare | wallet-4-spare | waiting |
| WALLET 5 · card looks | local_ba9f15a2-32f8-497f-a732-6e7c643f5fd9 | stage 1 | claude/wallet-5-spare-fa2d71 | merged, archived |
| WALLET 6 · competitor research (done) | local_b1a8f9e6-fb41-4d7b-9912-c6d8d97991fd | stage 2 | claude/wallet-6-spare-92a356 | merged, archived |
| WALLET 7 · core app (done) | local_de4db5c3-ee4b-4726-8264-e4b9a4856284 | stage 3 | claude/wallet-7-spare-920d29 | merged, archived |
| WALLET 8 · Apple Wallet (done) | local_0089f7fd-1209-479c-865d-91d3c2ae5c1a | stage 4 | claude/wallet-8-spare-feb8db | merged, archived |
| WALLET 9 · Google Wallet (done) | local_356a3791-402b-4004-a53a-6bf3ef9b2cde | stage 5 | claude/wallet-9-spare-d1163d | merged via WALLET 10, archived |
| WALLET 10 · dashboard + launch (done) | local_8e72e0fb-42b8-43fa-981b-198527b64ac4 | stage 6 + Google merge | claude/wallet-10-spare-cdb879 | merged, archived |
| WALLET 11 · spare | local_d6bca697-1a74-46f2-ad73-2ecd27ea71a0 | spare | wallet-11-spare | waiting |
| WALLET 12 · spare | local_5e0bcb16-dec0-4b6f-a456-7a30d8c0bbc1 | spare | wallet-12-spare | waiting |
| WALLET 13 · spare | local_cf62e409-8cf3-4e0c-a133-fb5b384b935e | spare | wallet-13-spare | waiting |
| WALLET 14 · spare | local_09824364-7739-4b21-b35a-dfae1e2ddd43 | spare | wallet-14-spare | waiting |
| WALLET 15 · spare | local_efcbc50f-6c87-445e-9ea8-fcc5ad094cf4 | spare | wallet-15-spare | waiting |
| WALLET 16 · spare | local_8e4e10a7-f868-40be-8599-4655c4a552bc | spare | wallet-16-spare | waiting |
| WALLET 17 · spare | local_2113657a-f47e-417b-b9e5-551cd9a90a4d | spare | wallet-17-spare | waiting |

## Added on the way
| The user's words | Where it goes | Done? |
|---|---|---|

## Found
- G6: Apple `locations` + `maxDistance` 100 + `relevantText` still documented; iOS decides when. Google: use `merchantLocations` (old `locations` deprecated); Google sets radius and text. Fallback: Apple changeMessage push, Google TEXT_AND_NOTIFY (max 3 a day).
- G6 check for Google adjusted (forced by Google's docs): 'merchantLocations holds the shop coordinates' instead of 'max 100 m'.
- Wallet allows the logo only at top left; counters sit as near as Wallet allows. Monospace text and stamps must be drawn into the strip image, redrawn per stamp count.

## Needs the user
- Run scripts/go-live.sh in the 'go live' terminal tab: Supabase connection strings, 4 PINs, Vercel sign-in (secrets typed by the user only).
- Before go-live: change the dev staff PINs (Luluz 111111, SNAQ 222222); give the real SNAQ Bar coordinates.
- Apple Developer account ($99/year, approval can take 1-2 days): start now, it blocks stage 4.
- Google Pay & Wallet Console issuer account (free): blocks stage 5.
- Logos, colours, a photo per brand (placeholders until then); exact SNAQ Bar address; reward rules (e.g. 8 matcha -> 1 free; which products count); spelling "Luluz" or "Lulu's".

## Score log
2026-12-12: 0/11 golden asks pass, plan only.
2026-12-12: yes to all; 17 sub-chats started. 1-4 never started (folder not trusted); stages 1 and 2 moved to spares 5 and 6; 11 spares waiting (7-17).
2026-12-12: 1/11 pass (G10). Stage 2 merged; research page published privately.
2026-12-12: 1/11 pass. 12 designs shown to user; stage 3 started in WALLET 7.
2026-12-12: 2/11 pass (G1, G10). Picks: Luluz A3, SNAQ B3.
2026-12-12: 3/11 pass (G1, G3, G10). Stage 3 merged; stages 4 and 5 started side by side (WALLET 8, 9).
2026-12-12: 3/11 pass for real (G1, G3, G10); G2, G4-G8 pass locally on test cert/mocks. Stage 4 merged; stage 6 started (WALLET 10).
2026-12-12: all 6 stages built and merged (ea54d98). Real: 3/11 (G1, G3, G10). Locally on test keys: G2, G4-G8, G11. Left: deploy (G9) and real Apple/Google keys.
2026-12-13: Supabase project wallet-loyalty created (ref kwtczsbdxbkcnblaaesz, eu-central-1, free). Go-live script ready; waits on the user.

## Added (2026-12-13)
User: "lets focus on luluz now, want a counter that will be adjustable and I want to know how many items i got from them using this style" (+ 2 brand PDFs: "lulu.z - brand identity & strategy", "Style Guide - Lulu.z").
- A1 "adjustable" = owner sets the goal (picked "Owner sets goal"). G12: owner changes Luluz goal 8 -> 10 and reward text in /dashboard/luluz; the business row shows 10; a Luluz card redraws with 10 seals and the right "N more" line; Apple push + Google patch sent; SNAQ untouched; full golden exits 0. Stage 7, WALLET 11.
- A1 DONE: merged 3375e33 (G12 19/19, full golden exit 0, per WALLET 11).
- A2 Luluz card redrawn in the brand style, with "items from Luluz" (lifetime) clearly on the card. Waits on the PDFs: macOS blocks reading them inside WhatsApp, user saves them to Downloads. Stage 8, after A1.
- A3 (2026-12-13) User: "also save work here undere separate output files for each client - https://github.com/vladizaur/Wallets-add-on-". Done locally: clients/luluz, clients/snaq (d21f25e); origin set. Pushed after the user fixed access. The repo is public; brand PDFs are kept out (brand/ ignored).
- A2 looks: 3 designs (1 Spruce Ritual, 2 Honeydew Kokoro, 3 Tile Wall) merged 6868e19; waiting on the user's pick.
- A2 pick: user chose "2 Honeydew Kokoro". G13: the real lulu.z pass (strip in .pkpass, Google image, web card) is drawn in Honeydew Kokoro at goals 8 and 10, name 'lulu.z', brand colours from STYLE.md; SNAQ unchanged; full golden exit 0. Stage 8 build, WALLET 13.
- A2 DONE: merged bfcaf1a (G13 19/19; full golden 173 PASS 0 FAIL, exit 0, per WALLET 13). SNAQ byte-identical. Not yet on the live site (go-live pending).
- 2026-12-14 go-live prep (WALLET 14, merged): Supabase 14 tables + seed, no dev PINs; Vercel project wallet-loyalty (prj_3bgmlH7CUlMeQxO4ugDohFPiyYQu) git-linked, APP_URL https://wallet-loyalty-vladizaur.vercel.app; go-live.sh checks each answer. Open: Vercel login protection is on for .vercel.app.
- 2026-12-14 user chose "Turn it off (Recommended)": Vercel login protection now previews only (production public); node 24.x set to match tests.
- 2026-12-15 LIVE: https://wallet-loyalty-eta.vercel.app (go-live.sh DONE; real PINs in user's Desktop/wallet-PINs.txt). Live golden (main chat): G3 6/6, G7 11/11, G8 20/20, G11 12/12, G12 6/6 (live-safe part), G13 2/2 PASS. Apple (G2, G4) and Google (G5, G6) FAIL on live: no Apple/Google keys yet (expected, needs user accounts). Cleanup ran. Score on live: 7 of 13 asks pass (G1, G3, G7, G8, G10, G11, G13 + G12 partial). Security: the DB password was typed at the shell prompt once (in zsh history) -> user to reset it and re-run go-live.sh.
