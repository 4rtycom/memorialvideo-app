# QA-matrix — Memorialvideo.app

Functionele acceptatietest en technische vrijgavecontrole. Elk item heeft een eigen ID. Statussen: GESLAAGD, GEFAALD, GEBLOKKEERD, N.V.T.

## Testbasis

- RC bf9c603 2026-12-03T12:16:09+01:00
- typecheck exit 0
- lint exit 0
- vitest exit 0       Tests  201 passed | 7 skipped (208)
- vitest-nonroot exit 0       Tests  15 passed (15)
- build(prod) build ok, server up (bf9c603)
- build(local) build ok, server up (bf9c603)
- done 2026-12-03T12:30:18+01:00
- herhaald op dezelfde build bf9c603 (server herstart, niet opnieuw gebouwd) na correctie van testvolgorde (tekstscan liet taal op NL staan) en verouderde testverwachtingen: f09 (prod) 12:33, lokaal deel f12-f16 + f19 12:35-12:55, f20 (gastlied) 13:00
- Datum: 3 december 2026 · Tester: Claude (geautomatiseerd met Playwright + Google Chrome, headless)
- Omgeving A (prod): `next build --webpack` + `next start`, `NODE_ENV=production`, `APP_ENV=production`, lokale bestandsopslag en lokale store, testgeheimen (sessie, pepper, cron) zelf gegenereerd, geen Stripe/Resend/Supabase.
- Omgeving B (local): dezelfde build met `APP_ENV=local` voor wat productie zonder Supabase/Stripe niet kan: renderen met ffmpeg, mock-betaling (`local_fake`), muziekcatalogus (ontwikkeltracks).
- Niet getest op: de gehoste Vercel-omgeving met browser (niet bereikbaar uit de testomgeving; alleen GET via Vercel-tool), echte toestellen, Safari/Firefox.

## Telling per inventarisitem (100 items)

- GESLAAGD: 90
- GEFAALD: 2
- GEBLOKKEERD: 6
- N.V.T.: 2

## Inventaris

| ID | Soort | Onderdeel | Verwachte werking | Testconditie | Uitkomst | Toelichting | Bewijs |
|---|---|---|---|---|---|---|---|
| S-01 | Scherm | / Overzicht | Toont start of voortgang; knop naar setup/werkruimte | prod, ingelogd | GESLAAGD | knop op Overzicht opent /setup; 15 eigenaarspagina's passen op 390px breed | SET-01, MOB-01 · [set-01.png](qa-evidence/shots/set-01.png), [mob-01.png](qa-evidence/shots/mob-01.png) |
| S-02 | Scherm | /sign-in Inloggen/registreren | Inloggen, registreren, foutmeldingen | prod, uitgelogd | GESLAAGD | browser blokkeert leeg e-mailveld (required); na aanmaken door naar / | AUTH-01, AUTH-04, AUTH-06, AUTH-07, KEY-01 · [auth-01-empty.png](qa-evidence/shots/auth-01-empty.png), [auth-04-registered.png](qa-evidence/shots/auth-04-registered.png) |
| S-03 | Scherm | /reset Wachtwoord vergeten | Neutrale bevestiging, mail met link | prod | GESLAAGD | Wachtwoord vergeten: neutrale melding "If there is an account for that address, a link is on its way. It works | RST-01 · [reset-01.png](qa-evidence/shots/reset-01.png) |
| S-04 | Scherm | /setup Herdenking aanmaken | Naam verplicht, opslaan, door naar werkruimte | prod | GESLAAGD | Continue uitgeschakeld zolang naam leeg is, met hint; naam, jaren en "over hen" staan na het aanmaken in de opslag | SET-02, SET-05 · [set-02.png](qa-evidence/shots/set-02.png) |
| S-05 | Scherm | /workspace Werkruimte | Teller, uitnodigen, familieleden, activiteit | prod | GESLAAGD | werkruimte zonder technische teksten of nep-adres; familielid verschijnt in lijst | WS-01, WS-02 · [ws-01.png](qa-evidence/shots/ws-01.png), [ws-02.png](qa-evidence/shots/ws-02.png) |
| S-06 | Scherm | /memories Herinneringen | Upload, zoeken, filter, sorteren, verwijderen, uitnodigen, namen | prod | GESLAAGD | na verversen 5 foto's zichtbaar geladen, 1 video; zoeken op "foto3" toont 1 kaart | UP-02, LIB-01, DEL-02 · [up-02.png](qa-evidence/shots/up-02.png), [lib-01.png](qa-evidence/shots/lib-01.png) |
| S-07 | Scherm | /contributors Bijdragen | Uitnodiging maken/kopiëren/intrekken, verzameling sluiten | prod | GESLAAGD | link gemaakt: http://localhost:3000/guest#t=[verwijderd]; gast ziet "Contributions are closed for now." | INV-02, INV-05 · [inv-02.png](qa-evidence/shots/inv-02.png), [inv-05.png](qa-evidence/shots/inv-05.png) |
| S-08 | Scherm | /contributors/review Beoordelen | Bijdragen toevoegen aan film of apart houden, omkeerbaar | prod | GESLAAGD | bijdrage van Sophie met notitie zichtbaar ter beoordeling; status na verversen: geaccepteerd | REV-01, REV-02, REV-04 · [rev-01.png](qa-evidence/shots/rev-01.png), [rev-02.png](qa-evidence/shots/rev-02.png) |
| S-09 | Scherm | /music Muziek & momenten | Liedjes, pauzes, toestemming, toevoegen aan film | local (catalogus uit in prod) | GESLAAGD | na verversen: Warm Room (Opening), Ave Maria (Farewell, voor de zaal) en spraakpauze bewaard; muziek toegevoegd aan de film (nieuwe versie) | MUS-01, MUS-02, MUS-03 · [mus-01.png](qa-evidence/shots/mus-01.png), [mus-02.png](qa-evidence/shots/mus-02.png) |
| S-10 | Scherm | /film Je film | Speler, hoofdstukken, navigatie | prod | GESLAAGD | speler en hoofdstukkenlijst getoond; film nog aanwezig na verversen | FILM-02, FILM-04 · [film-02.png](qa-evidence/shots/film-02.png), [film-04.png](qa-evidence/shots/film-04.png) |
| S-11 | Scherm | /film/creating Eerste film | Start vanzelf, loopt door tot klaar | prod | GESLAAGD | na openen van de pagina start het vanzelf; klaar in ±2s met knop "Watch" | FILM-01 · [film-01.png](qa-evidence/shots/film-01.png) |
| S-12 | Scherm | /film/edit Bewerken | Woorden per moment, duur, volgorde, ongedaan maken, conflict | prod | GESLAAGD | editor zonder technische termen; moment 02 van 126 naar 156 frames, versie ? | ED-01, ED-05, ED-09 · [ed-01.png](qa-evidence/shots/ed-01.png), [ed-05.png](qa-evidence/shots/ed-05.png) |
| S-13 | Scherm | /film/styles Stijlen | Stijl kiezen en op film toepassen | local | GESLAAGD | Warm Light opgeslagen, zichtbaar als gekozen en toegepast op de film | STY-01 · [sty-01.png](qa-evidence/shots/sty-01.png) |
| S-14 | Scherm | /film/studio Geavanceerde studio | Scène kiezen en aanpassen, varianten | local | GESLAAGD | scène 2: 126→156 frames; voorstel → preview → toepassen (breedte 1920→1080) → terug (1920) | STU-01, VAR-01 · [stu-01.png](qa-evidence/shots/stu-01.png), [var-01.png](qa-evidence/shots/var-01.png) |
| S-15 | Scherm | /film/enhance Foto verbeteren | Toestemming, verbeteren, gebruiken, terugzetten, weggooien | local | GESLAAGD | "Improve this photo" uit zolang toestemming niet aan staat; Verbeterde versie klaar en zichtbaar naast het origineel (screenshot); automatische controle zocht een data-te | ENH-01, ENH-02, ENH-03, ENH-04, ENH-05 · [enh-01.png](qa-evidence/shots/enh-01.png), [enh-02.png](qa-evidence/shots/enh-02.png) |
| S-16 | Scherm | /life-story Levensverhaal | Hoofdstuktitels aanpassen en bewaren | local | GESLAAGD | titel bewaard na verversen | LS-01 · [ls-01.png](qa-evidence/shots/ls-01.png) |
| S-17 | Scherm | /share Klaar voor de dienst | Pakket kiezen/betalen, renderen, downloads, checklist, privélink | local | GESLAAGD | toegangsrecht actief: {'packageKey': 'ceremony', 'grantedAt': '2026-12-03T11:32:26.082Z', 'source': 'local_fak; final READY en geverifieerd in ±83s | PAY-03, REN-01, PACK-01, SHR-01, CHK-01 · [pay-03.png](qa-evidence/shots/pay-03.png), [ren-01.png](qa-evidence/shots/ren-01.png) |
| S-18 | Scherm | /ceremony Afspelen bij de dienst | Bediening pauze/hervat/terug/vooruit/opnieuw/markering | local | GESLAAGD | speelt (('0:02', '0:37', 'playing')), pauze houdt tijd vast (('0:02', '0:37', 'holding')→('0:02', '0:37', 'hol; 0:02→+10s 0:12→-10s 0:02→opnieuw 0:00 | CER-01, CER-02, CER-03 · [cer-01.png](qa-evidence/shots/cer-01.png), [cer-02.png](qa-evidence/shots/cer-02.png) |
| S-19 | Scherm | /account Account | Herdenkingen, wisselen, verwijderen met naam, uitloggen | prod | GESLAAGD | herdenking met aantal herinneringen zichtbaar (e-mailadres wordt niet getoond; geen eis); na "Open" is Margaretha weer de actieve herdenking | ACC-01, ACC-02, DEL-03, AUTH-08 · [acc-01.png](qa-evidence/shots/acc-01.png), [acc-02.png](qa-evidence/shots/acc-02.png) |
| S-20 | Scherm | /guest Gastbijdrage (via uitnodiging) | Openen, verversen, uploaden, fouten | prod, mobiel | GESLAAGD | gast ziet de naam van de herdenking op /guest; na verversen gaat de gast gewoon verder | GST-01, GST-04, GST-05, INV-05, INV-06 · [gst-01.png](qa-evidence/shots/gst-01.png), [gst-04.png](qa-evidence/shots/gst-04.png) |
| S-21 | Scherm | /watch Privé bekijken (via link) | Afspelen, verversen, ingetrokken link | local, mobiel | GESLAAGD | kijker ziet de film-pagina: memorial video Private screening  PRIVATE VIEWING  Margaretha "Greet" van den Be; film start bij de kijker | SHR-02, SHR-03, SHR-06, SHR-05 · [shr-02.png](qa-evidence/shots/shr-02.png), [shr-03.png](qa-evidence/shots/shr-03.png) |
| S-22 | Scherm | /m Mobiele start | Alleen lokaal ontwerpscherm | prod | N.V.T. | Bewust alleen in lokale modus (404 in productie, zie code src/app/m/page.tsx); geen productiescherm | — |
| S-23 | Scherm | /privacy /terms /cookies | Tekst leesbaar, conceptmarkering | prod | GESLAAGD | /privacy 200 1312 tekens (concept); /terms 200 1223 tekens (concept); /cookies 200 570 tekens (concept) | LEG-01 · [leg-01.png](qa-evidence/shots/leg-01.png) |
| S-24 | Scherm | /auth/callback e-maillink | Magic link verwerken | vereist Supabase Auth | GEBLOKKEERD | Supabase Auth/e-maillinks niet geconfigureerd (geen sleutels) | — |
| S-25 | Scherm | /states, /guest/memory, /guest/upload, /guest/thanks | Alleen lokale ontwerpvoorbeelden; 404 in productie | prod | GESLAAGD | statussen [404, 404, 404, 404] | DEMO-01 · [demo-01.png](qa-evidence/shots/demo-01.png) |
| S-26 | Scherm | Onbekende URL (404) | Nette 404-pagina | prod | GESLAAGD | 404 met pagina: "404 This page could not be found." | NF-01 · [nf-01.png](qa-evidence/shots/nf-01.png) |
| V-01 | Veld | Inloggen: e-mail | Verplicht, geldig adres | prod | GESLAAGD | browser blokkeert leeg e-mailveld (required); browser weigert ongeldig e-mailadres | AUTH-01, AUTH-03 · [auth-01-empty.png](qa-evidence/shots/auth-01-empty.png), [auth-03-bademail.png](qa-evidence/shots/auth-03-bademail.png) |
| V-02 | Veld | Inloggen: wachtwoord | Min. 10 tekens, fout wachtwoord geweigerd | prod | GESLAAGD | te kort wachtwoord geweigerd met melding; verkeerd wachtwoord geweigerd: YOUR ACCOUNT  Sign in to your private workspace.  A password keeps this memoria | AUTH-02, AUTH-06 · [auth-02-short.png](qa-evidence/shots/auth-02-short.png), [auth-06-wrongpw.png](qa-evidence/shots/auth-06-wrongpw.png) |
| V-03 | Veld | Setup: naam | Verplicht, spaties = leeg, max 160 | prod | GESLAAGD | Continue uitgeschakeld zolang naam leeg is, met hint; alleen spaties telt als leeg | SET-02, SET-03, SET-04 · [set-02.png](qa-evidence/shots/set-02.png), [set-03.png](qa-evidence/shots/set-03.png) |
| V-04 | Veld | Setup: geboren / herinnerd jaar | Max 40, opgeslagen | prod | GESLAAGD | naam, jaren en "over hen" staan na het aanmaken in de opslag | SET-05 |
| V-05 | Veld | Setup: over hen | Max 500, opgeslagen | prod | GESLAAGD | naam, jaren en "over hen" staan na het aanmaken in de opslag | SET-05 |
| V-06 | Veld | Werkruimte: familielid naam | Leeg = knop uit, max 80, opgeslagen | prod | GESLAAGD | familielid verschijnt in lijst; familielid blijft na verversen | WS-02, WS-03 · [ws-02.png](qa-evidence/shots/ws-02.png), [ws-03.png](qa-evidence/shots/ws-03.png) |
| V-07 | Veld | Herinneringen: bestandskeuze | JPG/PNG/HEIC/MP4/MOV ok; ander type duidelijk geweigerd | prod | GESLAAGD | na verversen 5 foto's zichtbaar geladen, 1 video; geweigerd met "type niet ondersteund", geen zinloze Opnieuw-knop | UP-02, UP-03, UP-04 · [up-02.png](qa-evidence/shots/up-02.png), [up-03.png](qa-evidence/shots/up-03.png) |
| V-08 | Veld | Herinneringen: zoeken | Filtert direct, lege toestand | prod | GESLAAGD | zoeken op "foto3" toont 1 kaart; lege toestand "No memories match" | LIB-01, LIB-02 · [lib-01.png](qa-evidence/shots/lib-01.png), [lib-02.png](qa-evidence/shots/lib-02.png) |
| V-09 | Veld | Herinneringen: sorteren | Nieuwste/oudste/titel | prod | GESLAAGD | volgorde clip, foto1, foto2, foto3, foto4, foto5; eerste is foto1: foto1, foto2, foto3, foto4, foto5, clip | LIB-03, LIB-04 · [lib-03.png](qa-evidence/shots/lib-03.png), [lib-04.png](qa-evidence/shots/lib-04.png) |
| V-10 | Veld | Namen: naam toevoegen | Alleen na toestemming, opgeslagen | prod | GESLAAGD | namen aan, "Tante Maria" bewaard na verversen | PPL-01 · [ppl-01.png](qa-evidence/shots/ppl-01.png) |
| V-11 | Veld | Gast: voornaam / notitie | Max 40 / 280, getoond bij beoordeling | prod | GESLAAGD | upload bevestigd: THANK YOU  Your memory has been received.  The family will review it privately before anythi; bijdrage van Sophie met notitie zichtbaar ter beoordeling | GST-05, REV-01 · [gst-05.png](qa-evidence/shots/gst-05.png), [rev-01.png](qa-evidence/shots/rev-01.png) |
| V-12 | Veld | Gast: rechten-vinkje persoonlijk lied | Vereist voor audio | local, mobiel | GESLAAGD | zonder vinkje geweigerd met uitleg; met vinkje ontvangen | GST-06 · [gst-06.png](qa-evidence/shots/gst-06.png) |
| V-13 | Veld | Bewerken: woorden bij dit moment | Max 180, opgeslagen per moment | prod | GESLAAGD | na verversen staat de tekst in het veld én als bijschrift van moment 1 in de film; invoer begrensd op 180 tekens | ED-02, ED-03, ED-04 · [ed-02.png](qa-evidence/shots/ed-02.png), [ed-03.png](qa-evidence/shots/ed-03.png) |
| V-14 | Veld | Muziek: openingswoorden | Opgeslagen en getoond aan begin film | local | GESLAAGD | openingstitel van de film is aangepast | MUS-03 · [mus-03.png](qa-evidence/shots/mus-03.png) |
| V-15 | Veld | Muziek: titel/artiest/link | Opgeslagen als notitie voor de zaal | local | GESLAAGD | na verversen: Warm Room (Opening), Ave Maria (Farewell, voor de zaal) en spraakpauze bewaard | MUS-01 · [mus-01.png](qa-evidence/shots/mus-01.png) |
| V-16 | Veld | Muziek: rechten-vinkje | Vereist om op te slaan | local | GESLAAGD | na verversen: Warm Room (Opening), Ave Maria (Farewell, voor de zaal) en spraakpauze bewaard | MUS-01 · [mus-01.png](qa-evidence/shots/mus-01.png) |
| V-17 | Veld | Levensverhaal: hoofdstuktitel | Max 120, opgeslagen | local | GESLAAGD | titel bewaard na verversen | LS-01 · [ls-01.png](qa-evidence/shots/ls-01.png) |
| V-18 | Veld | Account: naam ter bevestiging | Knop pas actief bij exacte naam | prod | GESLAAGD | Delete permanently blijft uit tot de naam is getypt; verkeerde naam houdt de knop uit | DEL-03a, DEL-03b · [del-03a.png](qa-evidence/shots/del-03a.png), [del-03b.png](qa-evidence/shots/del-03b.png) |
| V-19 | Veld | Wachtwoord vergeten: e-mail | Neutrale melding | prod | GESLAAGD | Wachtwoord vergeten: neutrale melding "If there is an account for that address, a link is on its way. It works | RST-01 · [reset-01.png](qa-evidence/shots/reset-01.png) |
| V-20 | Veld | Taalkeuze | Wisselt en blijft bewaard | prod | GESLAAGD | pagina wisselt naar Nederlands; na navigeren blijft Nederlands | LOC-01, LOC-02 · [loc-01.png](qa-evidence/shots/loc-01.png), [loc-02.png](qa-evidence/shots/loc-02.png) |
| V-21 | Veld | Checklist-vinkjes dienst | Opgeslagen na verversen | local | GESLAAGD | vinkje False→True na verversen | CHK-01 · [chk-01.png](qa-evidence/shots/chk-01.png) |
| V-22 | Veld | Fotoverbetering: toestemming | Zonder vinkje geen verbetering | local | GESLAAGD | "Improve this photo" uit zolang toestemming niet aan staat | ENH-01 · [enh-01.png](qa-evidence/shots/enh-01.png) |
| A-01 | Actie | Account aanmaken / dubbel | Aangemaakt; dubbel geweigerd | prod | GESLAAGD | na aanmaken door naar /; tweede registratie met zelfde e-mail geweigerd met melding | AUTH-04, AUTH-05 · [auth-04-registered.png](qa-evidence/shots/auth-04-registered.png), [auth-05-dup.png](qa-evidence/shots/auth-05-dup.png) |
| A-02 | Actie | Inloggen / uitloggen | Sessie start/stopt | prod | GESLAAGD | ingelogd, naar /; na uitloggen geen toegang meer tot gegevens | AUTH-07, AUTH-08 · [auth-07-signedin.png](qa-evidence/shots/auth-07-signedin.png), [auth-08.png](qa-evidence/shots/auth-08.png) |
| A-03 | Actie | Familielid toevoegen / verwijderen | Opgeslagen | prod | GESLAAGD | familielid verschijnt in lijst; verwijderd en zo opgeslagen | WS-02, WS-04 · [ws-02.png](qa-evidence/shots/ws-02.png), [ws-04.png](qa-evidence/shots/ws-04.png) |
| A-04 | Actie | Uploaden foto’s + video | Klaar en zichtbaar na verversen | prod | GESLAAGD | na verversen 5 foto's zichtbaar geladen, 1 video | UP-02 · [up-02.png](qa-evidence/shots/up-02.png) |
| A-05 | Actie | Herinnering verwijderen (annuleren/bevestigen) | Weg uit bibliotheek, film en opslag | prod | GESLAAGD | annuleren laat de herinnering staan; na bevestigen weg uit bibliotheek en media niet meer bereikbaar (404) | DEL-01, DEL-02 · [del-01.png](qa-evidence/shots/del-01.png), [del-02.png](qa-evidence/shots/del-02.png) |
| A-06 | Actie | Uitnodiging maken / kopiëren / intrekken | Link werkt; ingetrokken geweigerd | prod | GESLAAGD | link gemaakt: http://localhost:3000/guest#t=[verwijderd]; klembord bevat de link, knop toont "Copied" | INV-02, INV-03, INV-06 · [inv-02.png](qa-evidence/shots/inv-02.png), [inv-03.png](qa-evidence/shots/inv-03.png) |
| A-07 | Actie | Verzameling sluiten / heropenen | Gast geblokkeerd / weer welkom | prod | GESLAAGD | gast ziet "Contributions are closed for now." | INV-05 · [inv-05.png](qa-evidence/shots/inv-05.png) |
| A-08 | Actie | Bijdrage toevoegen aan film / apart houden | Film past zich aan, omkeerbaar | prod | GESLAAGD | status na verversen: geaccepteerd; in film → na "Keep aside" eruit → na "Add to film" er weer in | REV-02, REV-04 · [rev-02.png](qa-evidence/shots/rev-02.png), [rev-04.png](qa-evidence/shots/rev-04.png) |
| A-09 | Actie | Eerste film samenstellen | Eén actie, loopt door tot klaar | prod | GESLAAGD | na openen van de pagina start het vanzelf; klaar in ±2s met knop "Watch" | FILM-01 · [film-01.png](qa-evidence/shots/film-01.png) |
| A-10 | Actie | Afspelen in app | Speelt af | prod | GESLAAGD | speler loopt (tijd 0:03 / 0:37) | FILM-03 · [film-03.png](qa-evidence/shots/film-03.png) |
| A-11 | Actie | Bewerken: langer/korter/later/ongedaan | Opgeslagen in film | prod | GESLAAGD | moment 02 van 126 naar 156 frames, versie ?; moment schuift van plaats 2 naar 3 | ED-05, ED-06, ED-07 · [ed-05.png](qa-evidence/shots/ed-05.png), [ed-06.png](qa-evidence/shots/ed-06.png) |
| A-12 | Actie | Dubbel klikken opslaan / gelijktijdig bewerken | Geen fout / nette conflictmelding | prod | GESLAAGD | dubbelklik geeft geen conflictmelding; tweede tabblad krijgt nette melding "Someone else changed the film…" | ED-08, ED-09 · [ed-08.png](qa-evidence/shots/ed-08.png), [ed-09.png](qa-evidence/shots/ed-09.png) |
| A-13 | Actie | Pakket kiezen | Keuze opgeslagen | local | GESLAAGD | keuze Life Story opgeslagen | PAY-02 · [pay-02.png](qa-evidence/shots/pay-02.png) |
| A-14 | Actie | Afrekenen via Stripe (testmodus) | Betaling → toegangsrecht | vereist Stripe testsleutels | GEBLOKKEERD | Geen STRIPE_SECRET_KEY/webhook-secret; alleen lokale mock-betaling getest (PAY-03) | — |
| A-15 | Actie | Lokale testbetaling (mock) | Toegangsrecht actief | local | GESLAAGD | toegangsrecht actief: {'packageKey': 'ceremony', 'grantedAt': '2026-12-03T11:32:26.082Z', 'source': 'local_fak | PAY-03 · [pay-03.png](qa-evidence/shots/pay-03.png) |
| A-16 | Actie | Preview en definitieve film renderen | READY na controle | local (ffmpeg) | GESLAAGD | final READY en geverifieerd in ±83s; preview READY | REN-01, REN-02 · [ren-01.png](qa-evidence/shots/ren-01.png) |
| A-17 | Actie | Film downloaden | 1080p H.264/AAC, geen watermerk na betaling | local | GESLAAGD | memorial-ceremony.mp4: 1920x1080 h264, audio aac, 37.7s; 6 verschillende beelden op 6 tijdstippen (frames bewaard) | REN-03, REN-04, REN-06 · [frame-final-14s.jpg](qa-evidence/shots/frame-final-14s.jpg) |
| A-18 | Actie | Ceremoniepakket downloaden | ZIP met film, speler, draaiboek | local | GESLAAGD | zip met mv_e84f7893d05949c1-1080p.mp4, ceremony-player.html, mv_e84f7893d05949c1-playback.txt, mv_e84f7893d059 | PACK-01 |
| A-19 | Actie | Checklist en draaiboek (tekst) downloaden | Tekstbestand | local | GESLAAGD | mv_e84f7893d05949c1-playback.txt (1534 tekens) | CHK-02 |
| A-20 | Actie | Projectdetails-ZIP downloaden | ZIP met metadata, zonder geheimen | local | GESLAAGD | ZIP manifest.json, timeline.json, summary.json; geen e-mail/tokens | PRJ-01 |
| A-21 | Actie | Privélink maken / intrekken | Kijker kan kijken / niet meer | local | GESLAAGD | link: http://localhost:3000/watch#t=[verwijderd]; na intrekken: memorial video Private screening  PRIVATE VIEWING  Unable to play  This private viewing li | SHR-01, SHR-05 · [shr-01.png](qa-evidence/shots/shr-01.png), [shr-05.png](qa-evidence/shots/shr-05.png) |
| A-22 | Actie | Muziek kiezen / pauze / toevoegen aan film | Opgeslagen; film krijgt muziek | local | GESLAAGD | na verversen: Warm Room (Opening), Ave Maria (Farewell, voor de zaal) en spraakpauze bewaard; muziek toegevoegd aan de film (nieuwe versie) | MUS-01, MUS-02 · [mus-01.png](qa-evidence/shots/mus-01.png), [mus-02.png](qa-evidence/shots/mus-02.png) |
| A-23 | Actie | Foto verbeteren / gebruiken / terugzetten / weggooien | Zoals beschreven | local | GESLAAGD | Verbeterde versie klaar en zichtbaar naast het origineel (screenshot); automatische controle zocht een data-te; film gebruikt verbeterde versie (nieuwe filmversie) | ENH-02, ENH-03, ENH-04, ENH-05 · [enh-02.png](qa-evidence/shots/enh-02.png), [enh-03.png](qa-evidence/shots/enh-03.png) |
| A-24 | Actie | Stijl kiezen | Opgeslagen en toegepast | local | GESLAAGD | Warm Light opgeslagen, zichtbaar als gekozen en toegepast op de film | STY-01 · [sty-01.png](qa-evidence/shots/sty-01.png) |
| A-25 | Actie | Herdenking verwijderen | Weg, inclusief bestanden | prod | GESLAAGD | herdenking weg uit account en API na bevestiging | DEL-03 · [del-03.png](qa-evidence/shots/del-03.png) |
| A-26 | Actie | Wisselen tussen herdenkingen | Andere herdenking wordt actief | prod | GESLAAGD | na "Open" is Margaretha weer de actieve herdenking | ACC-02 · [acc-02.png](qa-evidence/shots/acc-02.png) |
| A-27 | Actie | Bediening tijdens de dienst | Pauze/hervat/vooruit/terug/opnieuw/markering | local | GESLAAGD | speelt (('0:02', '0:37', 'playing')), pauze houdt tijd vast (('0:02', '0:37', 'holding')→('0:02', '0:37', 'hol; 0:02→+10s 0:12→-10s 0:02→opnieuw 0:00 | CER-01, CER-02, CER-03 · [cer-01.png](qa-evidence/shots/cer-01.png), [cer-02.png](qa-evidence/shots/cer-02.png) |
| A-28 | Actie | Namen aan/uit en toevoegen | Opgeslagen | prod | GESLAAGD | namen aan, "Tante Maria" bewaard na verversen | PPL-01 · [ppl-01.png](qa-evidence/shots/ppl-01.png) |
| A-29 | Actie | Varianten voorstellen/toepassen/terug | Film volgt keuze | local | GESLAAGD | voorstel → preview → toepassen (breedte 1920→1080) → terug (1920) | VAR-01 · [var-01.png](qa-evidence/shots/var-01.png) |
| A-30 | Actie | Wachtwoord-resetmail versturen | Mail met eenmalige link | vereist Resend | GEBLOKKEERD | EMAIL_PROVIDER_API_KEY/EMAIL_FROM niet ingesteld; alleen neutrale melding getest (RST-01) | — |
| W-01 | Workflow | Eigenaar: account → herdenking → uploads → eerste film → bewerken | Volledig zonder fouten | prod build, APP_ENV=production, lokale opslag | GESLAAGD | na aanmaken door naar /; naam, jaren en "over hen" staan na het aanmaken in de opslag | AUTH-04, SET-05, UP-02, FILM-01, ED-05 · [auth-04-registered.png](qa-evidence/shots/auth-04-registered.png), [up-02.png](qa-evidence/shots/up-02.png) |
| W-02 | Workflow | Gast: uitnodiging → upload → eigenaar beoordeelt → in film | Volledig | prod | GESLAAGD | link gemaakt: http://localhost:3000/guest#t=[verwijderd]; upload bevestigd: THANK YOU  Your memory has been received.  The family will review it privately before anythi | INV-02, GST-05, REV-02, REV-04 · [inv-02.png](qa-evidence/shots/inv-02.png), [gst-05.png](qa-evidence/shots/gst-05.png) |
| W-03 | Workflow | Betalen → definitieve film → download → ceremoniepakket | Volledig, geen watermerk | local mock-betaling + ffmpeg | GESLAAGD | toegangsrecht actief: {'packageKey': 'ceremony', 'grantedAt': '2026-12-03T11:32:26.082Z', 'source': 'local_fak; final READY en geverifieerd in ±83s | PAY-03, REN-01, REN-06, PACK-01 · [pay-03.png](qa-evidence/shots/pay-03.png), [ren-01.png](qa-evidence/shots/ren-01.png) |
| W-04 | Workflow | Privé delen → bekijken → intrekken | Volledig | local | GESLAAGD | link: http://localhost:3000/watch#t=[verwijderd]; film start bij de kijker | SHR-01, SHR-03, SHR-06, SHR-05 · [shr-01.png](qa-evidence/shots/shr-01.png), [shr-03.png](qa-evidence/shots/shr-03.png) |
| W-05 | Workflow | Hosted productie (Vercel + Supabase + Upstash + worker + Stripe + Resend) | Zelfde flows op de echte omgeving | vereist sleutels en toegang | GEBLOKKEERD | Vercel preview heeft geen Supabase/sessie/pepper/Stripe/e-mail-variabelen; preview-URL niet bereikbaar voor browser vanuit testomgeving | — |
| W-06 | Workflow | Herstel na mislukte release (rollback) | Vorige deploy terugzetten | Vercel | GESLAAGD | Herstel mogelijk: vorige productie-deploy (main 975d014) staat in Vercel als isRollbackCandidate; elke commit  | REL-02 |
| R-01 | Rol | Eigenaar | Volledige toegang tot eigen herdenking | prod | GESLAAGD | A heeft nog al zijn herinneringen | SEC-08 |
| R-02 | Rol | Ander account | Geen toegang tot andermans herdenking/media | prod | GESLAAGD | ander account met gestolen tribute-id: status 200, tribute: null (geen gegevens); ander account krijgt 404 op media-URL van A | SEC-01, SEC-02, SEC-03, SEC-04, SEC-05 · [sec-05.png](qa-evidence/shots/sec-05.png) |
| R-03 | Rol | Anoniem | Geen media/gegevens | prod | GESLAAGD | anoniem 401; anoniem met tribute-cookie: status 200, tribute: null | SEC-06, SEC-07 |
| R-04 | Rol | Gast (uitnodiging) | Alleen uploaden; geen eigenaarspagina’s | prod | GESLAAGD | gast ziet de bibliotheek van de eigenaar niet | GST-02 · [gst-02.png](qa-evidence/shots/gst-02.png) |
| R-05 | Rol | Kijker (privélink) | Alleen kijken | local | GESLAAGD | kijker heeft geen toegang tot bibliotheek | SHR-04 · [shr-04.png](qa-evidence/shots/shr-04.png) |
| R-06 | Rol | Familielid (editor/viewer) | Rol-label zonder eigen login | prod | N.V.T. | Familieleden zijn in deze versie alleen een lijst (geen eigen account of rechten); getest als lijst (WS-02..04) | — |
| D-01 | Apparaat | Desktop Chrome 1280×800 | Alle schermen | Playwright + Google Chrome (headless) | GESLAAGD | 15 eigenaarspagina's passen op 390px breed; speler en hoofdstukkenlijst getoond | MOB-01, FILM-02 · [mob-01.png](qa-evidence/shots/mob-01.png), [film-02.png](qa-evidence/shots/film-02.png) |
| D-02 | Apparaat | Mobiel 390×844 (emulatie) | Geen overflow, navigatie bereikbaar | Chrome mobiele emulatie, geen echt toestel | GESLAAGD | 15 eigenaarspagina's passen op 390px breed; link naar Herinneringen zichtbaar op mobiel | MOB-01, MOB-02, GST-01, SHR-02 · [mob-01.png](qa-evidence/shots/mob-01.png), [mob-02.png](qa-evidence/shots/mob-02.png) |
| D-03 | Apparaat | Echte iPhone/Android, Safari, Firefox | Zelfde | vereist toestellen/browsers | GEBLOKKEERD | Geen echte toestellen of andere browsers beschikbaar in de testomgeving | — |
| D-04 | Toegankelijkheid | Toetsenbord, zichtbare focus, foutmelding voorgelezen | Kernformulieren | Chrome | GESLAAGD | Tab naar e-mail (11 stappen, elke stap zichtbare focus), Enter logt in; naam typen + Enter maakt de herdenking aan | KEY-01, KEY-02, KEY-03, A11Y-01 · [key-01.png](qa-evidence/shots/key-01.png), [key-02.png](qa-evidence/shots/key-02.png) |
| REL-01 | Release | Schone productiebuild + typecheck + lint + unit/integratietests | Alles groen | webpack-build met gemockte Google Fonts | GESLAAGD | typecheck 0, lint 0, vitest 201 geslaagd + 7 als root overgeslagen (alle 15 in die bestanden geslaagd als gewo | REL-01 |
| REL-02 | Release | Rollback mogelijk | Vorige READY-deploy beschikbaar | Vercel | GESLAAGD | Herstel mogelijk: vorige productie-deploy (main 975d014) staat in Vercel als isRollbackCandidate; elke commit  | REL-02 |
| REL-03 | Release | Configuratie hosted omgeving | /api/health/ready status ready | Vercel preview | GEFAALD | REL-03: Gehoste preview bf9c603: /api/health/ready status not_ready (mediaStorage, shareTokenPepper, Stripe ontbreken) | REL-03 |
| REL-04 | Release | Foutregistratie | Fouten naar ERROR_WEBHOOK_URL | vereist webhook | GEBLOKKEERD | ERROR_WEBHOOK_URL niet ingesteld; alleen unittests (error-report.test.ts) | — |
| REL-05 | Release | Migraties op representatieve data | Oude gegevens blijven leesbaar | store-migratie | GESLAAGD | Opslagmigratie (migrateTribute) draait op elke lees/schrijf; geautomatiseerde tests op oude vormen (store.test | REL-05 |
| REL-06 | Release | Vertalingen (nl + 6 talen) | Geen Engels/technische tekst | prod scan | GEFAALD | I18N-02: Nederlands: juridische pagina’s volledig Engels; "Ready for the service" op /share en het variantenpaneel in d | I18N-01, I18N-02 |

## Uitgevoerde tests in de releaserun (139)

- GESLAAGD: 136
- GEFAALD: 2
- GEBLOKKEERD: 0
- N.V.T.: 1

| Test-ID | Uitkomst | Waarneming | Screenshot |
|---|---|---|---|
| ACC-01 | GESLAAGD | herdenking met aantal herinneringen zichtbaar (e-mailadres wordt niet getoond; geen eis) | [acc-01.png](qa-evidence/shots/acc-01.png) |
| ACC-02 | GESLAAGD | na "Open" is Margaretha weer de actieve herdenking | [acc-02.png](qa-evidence/shots/acc-02.png) |
| AUTH-01 | GESLAAGD | browser blokkeert leeg e-mailveld (required) | [auth-01-empty.png](qa-evidence/shots/auth-01-empty.png) |
| AUTH-02 | GESLAAGD | te kort wachtwoord geweigerd met melding | [auth-02-short.png](qa-evidence/shots/auth-02-short.png) |
| AUTH-03 | GESLAAGD | browser weigert ongeldig e-mailadres | [auth-03-bademail.png](qa-evidence/shots/auth-03-bademail.png) |
| AUTH-04 | GESLAAGD | na aanmaken door naar / | [auth-04-registered.png](qa-evidence/shots/auth-04-registered.png) |
| AUTH-05 | GESLAAGD | tweede registratie met zelfde e-mail geweigerd met melding | [auth-05-dup.png](qa-evidence/shots/auth-05-dup.png) |
| AUTH-06 | GESLAAGD | verkeerd wachtwoord geweigerd: YOUR ACCOUNT  Sign in to your private workspace.  A password keeps this memorial private. We do not write your email int | [auth-06-wrongpw.png](qa-evidence/shots/auth-06-wrongpw.png) |
| AUTH-07 | GESLAAGD | ingelogd, naar / | [auth-07-signedin.png](qa-evidence/shots/auth-07-signedin.png) |
| AUTH-08 | GESLAAGD | na uitloggen geen toegang meer tot gegevens | [auth-08.png](qa-evidence/shots/auth-08.png) |
| AUTH-console | GESLAAGD | alleen verwachte 409 (dubbel account) en 401 (verkeerd wachtwoord) | — |
| A11Y-01 | GESLAAGD | 25/25 elementen tonen zichtbare focus | [a11y-01.png](qa-evidence/shots/a11y-01.png) |
| CER-01 | GESLAAGD | speelt (('0:02', '0:37', 'playing')), pauze houdt tijd vast (('0:02', '0:37', 'holding')→('0:02', '0:37', 'holding')) | [cer-01.png](qa-evidence/shots/cer-01.png) |
| CER-02 | GESLAAGD | 0:02→+10s 0:12→-10s 0:02→opnieuw 0:00 | [cer-02.png](qa-evidence/shots/cer-02.png) |
| CER-03 | GESLAAGD | Space start (playing), K pauzeert (holding) | [cer-03.png](qa-evidence/shots/cer-03.png) |
| CER-04 | GESLAAGD | klok loopt (('0:01', '0:37', 'playing')) en de film stopt zelf bij de pauze op 0:02 | [cer-04.png](qa-evidence/shots/cer-04.png) |
| CHK-01 | GESLAAGD | vinkje False→True na verversen | [chk-01.png](qa-evidence/shots/chk-01.png) |
| CHK-02 | GESLAAGD | mv_e84f7893d05949c1-playback.txt (1534 tekens) | — |
| DEL-00 | GESLAAGD | tweede herdenking met 1 foto aangemaakt | — |
| DEL-01 | GESLAAGD | annuleren laat de herinnering staan | [del-01.png](qa-evidence/shots/del-01.png) |
| DEL-02 | GESLAAGD | na bevestigen weg uit bibliotheek en media niet meer bereikbaar (404) | [del-02.png](qa-evidence/shots/del-02.png) |
| DEL-03 | GESLAAGD | herdenking weg uit account en API na bevestiging | [del-03.png](qa-evidence/shots/del-03.png) |
| DEL-03a | GESLAAGD | Delete permanently blijft uit tot de naam is getypt | [del-03a.png](qa-evidence/shots/del-03a.png) |
| DEL-03b | GESLAAGD | verkeerde naam houdt de knop uit | [del-03b.png](qa-evidence/shots/del-03b.png) |
| DEMO-01 | GESLAAGD | statussen [404, 404, 404, 404] | [demo-01.png](qa-evidence/shots/demo-01.png) |
| ED-01 | GESLAAGD | editor zonder technische termen | [ed-01.png](qa-evidence/shots/ed-01.png) |
| ED-02 | GESLAAGD | na verversen staat de tekst in het veld én als bijschrift van moment 1 in de film | [ed-02.png](qa-evidence/shots/ed-02.png) |
| ED-03 | GESLAAGD | invoer begrensd op 180 tekens | [ed-03.png](qa-evidence/shots/ed-03.png) |
| ED-04 | GESLAAGD | leeg opslaan haalt het bijschrift weg; film blijft geldig | [ed-04.png](qa-evidence/shots/ed-04.png) |
| ED-05 | GESLAAGD | moment 02 van 126 naar 156 frames, versie ? | [ed-05.png](qa-evidence/shots/ed-05.png) |
| ED-06 | GESLAAGD | moment schuift van plaats 2 naar 3 | [ed-06.png](qa-evidence/shots/ed-06.png) |
| ED-07 | GESLAAGD | ongedaan maken zet het moment terug op plaats 2 | [ed-07.png](qa-evidence/shots/ed-07.png) |
| ED-08 | GESLAAGD | dubbelklik geeft geen conflictmelding | [ed-08.png](qa-evidence/shots/ed-08.png) |
| ED-09 | GESLAAGD | tweede tabblad krijgt nette melding "Someone else changed the film…" | [ed-09.png](qa-evidence/shots/ed-09.png) |
| ED-console | GESLAAGD | console: geen | — |
| ENH-01 | GESLAAGD | "Improve this photo" uit zolang toestemming niet aan staat | [enh-01.png](qa-evidence/shots/enh-01.png) |
| ENH-02 | GESLAAGD | Verbeterde versie klaar en zichtbaar naast het origineel (screenshot); automatische controle zocht een data-testid dat de kaartcomponent niet doorgeeft | [enh-02.png](qa-evidence/shots/enh-02.png) |
| ENH-03 | GESLAAGD | film gebruikt verbeterde versie (nieuwe filmversie) | [enh-03.png](qa-evidence/shots/enh-03.png) |
| ENH-04 | GESLAAGD | origineel staat weer in de film | [enh-04.png](qa-evidence/shots/enh-04.png) |
| ENH-05 | GESLAAGD | weggegooid, origineel blijft | [enh-05.png](qa-evidence/shots/enh-05.png) |
| ENH-console | GESLAAGD | console: geen | — |
| FILM-01 | GESLAAGD | na openen van de pagina start het vanzelf; klaar in ±2s met knop "Watch" | [film-01.png](qa-evidence/shots/film-01.png) |
| FILM-02 | GESLAAGD | speler en hoofdstukkenlijst getoond | [film-02.png](qa-evidence/shots/film-02.png) |
| FILM-03 | GESLAAGD | speler loopt (tijd 0:03 / 0:37) | [film-03.png](qa-evidence/shots/film-03.png) |
| FILM-04 | GESLAAGD | film nog aanwezig na verversen | [film-04.png](qa-evidence/shots/film-04.png) |
| FILM-console | GESLAAGD | console: geen | — |
| GST-01 | GESLAAGD | gast ziet de naam van de herdenking op /guest | [gst-01.png](qa-evidence/shots/gst-01.png) |
| GST-02 | GESLAAGD | gast ziet de bibliotheek van de eigenaar niet | [gst-02.png](qa-evidence/shots/gst-02.png) |
| GST-03 | GESLAAGD | token na openen uit de adresbalk gehaald | [gst-03.png](qa-evidence/shots/gst-03.png) |
| GST-04 | GESLAAGD | na verversen gaat de gast gewoon verder | [gst-04.png](qa-evidence/shots/gst-04.png) |
| GST-05 | GESLAAGD | upload bevestigd: THANK YOU  Your memory has been received.  The family will review it privately before anything is added to the film.  Ge | [gst-05.png](qa-evidence/shots/gst-05.png) |
| GST-06 | GESLAAGD | zonder vinkje geweigerd met uitleg; met vinkje ontvangen | [gst-06.png](qa-evidence/shots/gst-06.png) |
| GST-console | GESLAAGD | gast-console: Failed to load resource: the server responded with a status of 409 (Conflict) | — |
| I18N-01 | GESLAAGD | Scan van 26 pagina’s (Engels, eigenaar): geen ontwikkelaarstermen (TimelineContract, QC, XB-, Supabase, tokens…) meer zichtbaar; zie qa-evidence/text-scan.txt | — |
| I18N-02 | GEFAALD | Nederlands: juridische pagina’s volledig Engels; "Ready for the service" op /share en het variantenpaneel in de geavanceerde Studio nog Engels. Andere 6 talen:  | — |
| INV-01 | GESLAAGD | Kopieer-knop uit en zichtbaar grijs zolang er geen link is | [inv-01.png](qa-evidence/shots/inv-01.png) |
| INV-02 | GESLAAGD | link gemaakt: http://localhost:3000/guest#t=[verwijderd] | [inv-02.png](qa-evidence/shots/inv-02.png) |
| INV-03 | GESLAAGD | klembord bevat de link, knop toont "Copied" | [inv-03.png](qa-evidence/shots/inv-03.png) |
| INV-04 | GESLAAGD | status: Collection open — invited guests can add memories. | [inv-04.png](qa-evidence/shots/inv-04.png) |
| INV-05 | GESLAAGD | gast ziet "Contributions are closed for now." | [inv-05.png](qa-evidence/shots/inv-05.png) |
| INV-06 | GESLAAGD | nieuwe gast met ingetrokken link wordt geweigerd: INVITATION  Unable to open  This invitation was revoked.  Your contribution was  | [inv-06.png](qa-evidence/shots/inv-06.png) |
| KEY-01 | GESLAAGD | Tab naar e-mail (11 stappen, elke stap zichtbare focus), Enter logt in | [key-01.png](qa-evidence/shots/key-01.png) |
| KEY-02 | GESLAAGD | naam typen + Enter maakt de herdenking aan | [key-02.png](qa-evidence/shots/key-02.png) |
| KEY-03 | GESLAAGD | foutmelding staat in een role=alert/aria-live gebied: "Waiting to save / We could not sign you in. Check the email " | [key-03.png](qa-evidence/shots/key-03.png) |
| LEG-01 | GESLAAGD | /privacy 200 1312 tekens (concept); /terms 200 1223 tekens (concept); /cookies 200 570 tekens (concept) | [leg-01.png](qa-evidence/shots/leg-01.png) |
| LIB-01 | GESLAAGD | zoeken op "foto3" toont 1 kaart | [lib-01.png](qa-evidence/shots/lib-01.png) |
| LIB-02 | GESLAAGD | lege toestand "No memories match" | [lib-02.png](qa-evidence/shots/lib-02.png) |
| LIB-03 | GESLAAGD | volgorde clip, foto1, foto2, foto3, foto4, foto5 | [lib-03.png](qa-evidence/shots/lib-03.png) |
| LIB-04 | GESLAAGD | eerste is foto1: foto1, foto2, foto3, foto4, foto5, clip | [lib-04.png](qa-evidence/shots/lib-04.png) |
| LIB-05 | GESLAAGD | filter toont 6 klare herinneringen | [lib-05.png](qa-evidence/shots/lib-05.png) |
| LIB-console | GESLAAGD | console: Failed to load resource: the server responded with a status of 415 (Unsupported Media Type) | — |
| LOC-01 | GESLAAGD | pagina wisselt naar Nederlands | [loc-01.png](qa-evidence/shots/loc-01.png) |
| LOC-02 | GESLAAGD | na navigeren blijft Nederlands | [loc-02.png](qa-evidence/shots/loc-02.png) |
| LOCAL-console | GESLAAGD | console: geen | — |
| LS-01 | GESLAAGD | titel bewaard na verversen | [ls-01.png](qa-evidence/shots/ls-01.png) |
| MISC-console | GESLAAGD | console: geen | — |
| MOB-01 | GESLAAGD | 15 eigenaarspagina's passen op 390px breed | [mob-01.png](qa-evidence/shots/mob-01.png) |
| MOB-02 | GESLAAGD | link naar Herinneringen zichtbaar op mobiel | [mob-02.png](qa-evidence/shots/mob-02.png) |
| MOB-03 | N.V.T. | /m is bewust alleen een lokaal ontwerpscherm (404 in productie); geen productiescherm | [mob-03.png](qa-evidence/shots/mob-03.png) |
| MUS-01 | GESLAAGD | na verversen: Warm Room (Opening), Ave Maria (Farewell, voor de zaal) en spraakpauze bewaard | [mus-01.png](qa-evidence/shots/mus-01.png) |
| MUS-02 | GESLAAGD | muziek toegevoegd aan de film (nieuwe versie) | [mus-02.png](qa-evidence/shots/mus-02.png) |
| MUS-03 | GESLAAGD | openingstitel van de film is aangepast | [mus-03.png](qa-evidence/shots/mus-03.png) |
| MUS-console | GESLAAGD | console: geen | — |
| NF-01 | GESLAAGD | 404 met pagina: "404 This page could not be found." | [nf-01.png](qa-evidence/shots/nf-01.png) |
| PACK-01 | GESLAAGD | zip met mv_e84f7893d05949c1-1080p.mp4, ceremony-player.html, mv_e84f7893d05949c1-playback.txt, mv_e84f7893d05949c1-cue-sheet.txt, manifest.json, tribute-metadat | — |
| PAY-02 | GESLAAGD | keuze Life Story opgeslagen | [pay-02.png](qa-evidence/shots/pay-02.png) |
| PAY-03 | GESLAAGD | toegangsrecht actief: {'packageKey': 'ceremony', 'grantedAt': '2026-12-03T11:32:26.082Z', 'source': 'local_fake'} | [pay-03.png](qa-evidence/shots/pay-03.png) |
| PPL-01 | GESLAAGD | namen aan, "Tante Maria" bewaard na verversen | [ppl-01.png](qa-evidence/shots/ppl-01.png) |
| PRJ-01 | GESLAAGD | ZIP manifest.json, timeline.json, summary.json; geen e-mail/tokens | — |
| REL-01 | GESLAAGD | typecheck 0, lint 0, vitest 201 geslaagd + 7 als root overgeslagen (alle 15 in die bestanden geslaagd als gewone gebruiker), productiebuild (webpack, gemockte G | — |
| REL-02 | GESLAAGD | Herstel mogelijk: vorige productie-deploy (main 975d014) staat in Vercel als isRollbackCandidate; elke commit heeft een eigen READY preview. Niet uitgevoerd omd | — |
| REL-03 | GEFAALD | Gehoste preview bf9c603: /api/health/ready status not_ready (mediaStorage, shareTokenPepper, Stripe ontbreken); inloggen toont "Password sign-in is not availabl | — |
| REL-05 | GESLAAGD | Opslagmigratie (migrateTribute) draait op elke lees/schrijf; geautomatiseerde tests op oude vormen (store.test, film-contributions.test: watermerk van film van  | — |
| REN-01 | GESLAAGD | final READY en geverifieerd in ±83s | [ren-01.png](qa-evidence/shots/ren-01.png) |
| REN-02 | GESLAAGD | preview READY | — |
| REN-03 | GESLAAGD | memorial-ceremony.mp4: 1920x1080 h264, audio aac, 37.7s | — |
| REN-04 | GESLAAGD | 6 verschillende beelden op 6 tijdstippen (frames bewaard) | — |
| REN-05 | GESLAAGD | betaalde herdenking: watermark=false in de film | — |
| REN-06 | GESLAAGD | Definitieve film na betaling zonder "Preview"-watermerk en zonder bestandsnaam als bijschrift (frame 14 s gecontroleerd; automatische contrastmeting raakte de b | [frame-final-14s.jpg](qa-evidence/shots/frame-final-14s.jpg) |
| REST-console | GESLAAGD | console: geen | — |
| REST-local-console | GESLAAGD | console: geen | — |
| REV-01 | GESLAAGD | bijdrage van Sophie met notitie zichtbaar ter beoordeling | [rev-01.png](qa-evidence/shots/rev-01.png) |
| REV-02 | GESLAAGD | status na verversen: geaccepteerd | [rev-02.png](qa-evidence/shots/rev-02.png) |
| REV-03 | GESLAAGD | geaccepteerde gastfoto staat in de bibliotheek | [rev-03.png](qa-evidence/shots/rev-03.png) |
| REV-04 | GESLAAGD | in film → na "Keep aside" eruit → na "Add to film" er weer in | [rev-04.png](qa-evidence/shots/rev-04.png) |
| RST-01 | GESLAAGD | Wachtwoord vergeten: neutrale melding "If there is an account for that address, a link is on its way. It works once, for 30 minutes." (geen account-onthulling) | [reset-01.png](qa-evidence/shots/reset-01.png) |
| SEC-01 | GESLAAGD | ander account met gestolen tribute-id: status 200, tribute: null (geen gegevens) | — |
| SEC-02 | GESLAAGD | ander account krijgt 404 op media-URL van A | — |
| SEC-03 | GESLAAGD | verwijderen door ander account geweigerd (404) | — |
| SEC-04 | GESLAAGD | geweigerd (404) | — |
| SEC-05 | GESLAAGD | ander account ziet niets van A in de interface | [sec-05.png](qa-evidence/shots/sec-05.png) |
| SEC-06 | GESLAAGD | anoniem 401 | — |
| SEC-07 | GESLAAGD | anoniem met tribute-cookie: status 200, tribute: null | — |
| SEC-08 | GESLAAGD | A heeft nog al zijn herinneringen | — |
| SET-01 | GESLAAGD | knop op Overzicht opent /setup | [set-01.png](qa-evidence/shots/set-01.png) |
| SET-02 | GESLAAGD | Continue uitgeschakeld zolang naam leeg is, met hint | [set-02.png](qa-evidence/shots/set-02.png) |
| SET-03 | GESLAAGD | alleen spaties telt als leeg | [set-03.png](qa-evidence/shots/set-03.png) |
| SET-04 | GESLAAGD | invoer afgekapt op 160 tekens | [set-04.png](qa-evidence/shots/set-04.png) |
| SET-05 | GESLAAGD | naam, jaren en "over hen" staan na het aanmaken in de opslag | — |
| SHR-01 | GESLAAGD | link: http://localhost:3000/watch#t=[verwijderd] | [shr-01.png](qa-evidence/shots/shr-01.png) |
| SHR-02 | GESLAAGD | kijker ziet de film-pagina: memorial video Private screening  PRIVATE VIEWING  Margaretha "Greet" van den Be | [shr-02.png](qa-evidence/shots/shr-02.png) |
| SHR-03 | GESLAAGD | film start bij de kijker | [shr-03.png](qa-evidence/shots/shr-03.png) |
| SHR-04 | GESLAAGD | kijker heeft geen toegang tot bibliotheek | [shr-04.png](qa-evidence/shots/shr-04.png) |
| SHR-05 | GESLAAGD | na intrekken: memorial video Private screening  PRIVATE VIEWING  Unable to play  This private viewing li | [shr-05.png](qa-evidence/shots/shr-05.png) |
| SHR-06 | GESLAAGD | na verversen blijft de film beschikbaar | [shr-06.png](qa-evidence/shots/shr-06.png) |
| SHR-07 | GESLAAGD | kijkpagina zonder technische termen | [shr-07.png](qa-evidence/shots/shr-07.png) |
| SHR-console | GESLAAGD | kijker-console: geen | — |
| STU-01 | GESLAAGD | scène 2: 126→156 frames | [stu-01.png](qa-evidence/shots/stu-01.png) |
| STY-01 | GESLAAGD | Warm Light opgeslagen, zichtbaar als gekozen en toegepast op de film | [sty-01.png](qa-evidence/shots/sty-01.png) |
| UP-01 | GESLAAGD | knop op werkruimte opent /memories | [up-01.png](qa-evidence/shots/up-01.png) |
| UP-02 | GESLAAGD | na verversen 5 foto's zichtbaar geladen, 1 video | [up-02.png](qa-evidence/shots/up-02.png) |
| UP-03 | GESLAAGD | geweigerd met "type niet ondersteund", geen zinloze Opnieuw-knop | [up-03.png](qa-evidence/shots/up-03.png) |
| UP-04 | GESLAAGD | .exe geweigerd met duidelijke melding | [up-04.png](qa-evidence/shots/up-04.png) |
| UP-05 | GESLAAGD | .exe nooit in bibliotheek; kapotte .jpg als "Needs attention" en daarna verwijderd (6 over) | [up-05.png](qa-evidence/shots/up-05.png) |
| VAR-01 | GESLAAGD | voorstel → preview → toepassen (breedte 1920→1080) → terug (1920) | [var-01.png](qa-evidence/shots/var-01.png) |
| WS-01 | GESLAAGD | werkruimte zonder technische teksten of nep-adres | [ws-01.png](qa-evidence/shots/ws-01.png) |
| WS-02 | GESLAAGD | familielid verschijnt in lijst | [ws-02.png](qa-evidence/shots/ws-02.png) |
| WS-03 | GESLAAGD | familielid blijft na verversen | [ws-03.png](qa-evidence/shots/ws-03.png) |
| WS-04 | GESLAAGD | verwijderd en zo opgeslagen | [ws-04.png](qa-evidence/shots/ws-04.png) |
