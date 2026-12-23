# Go-live-rapport — Memorialvideo.app

**Besluit: NO-GO VOOR LIVEGANG** (onderbouwing in §6)

## 1. Wat is getest

| | |
|---|---|
| Releasekandidaat | commit `bf9c603` op branch `ux/review-fixes` (PR #24) |
| Datum | 3 december 2026, 09:56–13:05 (Europe/Amsterdam) |
| Build | Schone productiebuild `next build --webpack` met gemockte Google Fonts (Google Fonts is niet bereikbaar vanuit de testomgeving). Vercel bouwt met Turbopack: de Vercel-build van `bf9c603` is **READY**. |
| Omgeving A — productiemodus | `next start`, `NODE_ENV=production`, `APP_ENV=production`, lokale opslag en lokale store. Testgeheimen (sessie, share-pepper, cron) zelf aangemaakt. Geen Stripe, Resend of Supabase. |
| Omgeving B — lokale modus | Dezelfde build met `APP_ENV=local`. Alleen voor wat in productie zonder Supabase en Stripe niet kan: video renderen met ffmpeg, betalen via de lokale mock (`local_fake`) en de muziekcatalogus (ontwikkeltracks). |
| Browser | Google Chrome (headless) via Playwright: desktop 1280×800 en mobiele emulatie 390×844. **Geen echte toestellen en geen Safari of Firefox.** |
| Gehoste omgeving | Vercel-preview `bf9c603`: alleen GET-verzoeken via de Vercel-tool. De preview-URL is niet bereikbaar voor een browser vanuit de testomgeving. |
| Testaccounts | `qa.owner@example.test` (eigenaar), `qa.other@example.test` (ander account), anonieme gast en kijker in aparte browsercontexten |

## 2. Aantallen per teststatus

Deze aantallen komen overeen met [QA-MATRIX.md](QA-MATRIX.md).

| Status | Inventarisitems (100) | Uitgevoerde tests in de releaserun (139) |
|---|---|---|
| GESLAAGD | 90 | 136 |
| GEFAALD | 2 | 2 |
| GEBLOKKEERD | 6 | — (zie inventaris) |
| N.V.T. | 2 | 1 |

**Automatische suite op `bf9c603`:**
- typecheck 0 fouten, lint 0 fouten;
- vitest: 201 geslaagd, 7 overgeslagen. De 7 slaan bewust over als root; als gewone gebruiker slagen alle 15 tests in die bestanden;
- productiebuild geslaagd.

Logs staan in `qa-evidence/`.

## 3. Kernflows van begin tot eind

| Flow | Resultaat | Omgeving |
|---|---|---|
| W-01 Eigenaar: account → herdenking → foto's en video uploaden → eerste film → bewerken | **GESLAAGD** | A (productiemodus) |
| W-02 Gast: uitnodiging → upload op mobiel → eigenaar beoordeelt → in de film, en er weer uit | **GESLAAGD** | A |
| W-03 Betalen → definitieve film renderen → downloaden (1080p H.264/AAC, geen watermerk) → ceremoniepakket | **GESLAAGD met mock-betaling** | B (lokale mock, geen Stripe) |
| W-04 Privélink → kijker (mobiel, zonder account) → verversen → intrekken | **GESLAAGD** | B |
| Bediening tijdens de dienst: pauze, hervatten, vooruit, terug, automatisch stoppen bij een spraakpauze | **GESLAAGD** (na reparatie) | B |
| W-05 Dezelfde flows op de gehoste omgeving (Vercel + Supabase + Upstash + worker + Stripe + Resend) | **GEBLOKKEERD** | ontbrekende configuratie en toegang |

## 4. Gevonden fouten, reparaties en hertest

Alle reparaties staan op `ux/review-fixes`. Elke fout is na reparatie opnieuw getest in de releaserun. Met **(regressietest)** gemarkeerde fouten hebben een geautomatiseerde test gekregen.

| # | Wat ik deed → verwacht → wat gebeurde | Impact | Reparatie | Hertest |
|---|---|---|---|---|
| F-01 | Productiebuild met webpack → slaagt → faalde: clientcomponenten importeerden servercode met `node:crypto` | Kwetsbare build | Browserveilige `…/client`-ingangen voor domain en i18n | REL-01 ✔ |
| F-02 | Pagina's openen → statusindicator → riep op elke pagina het zware `/api/health/ready` aan (Docker-check, limiet 30/min); daarna meldde de indicator "opslag niet beschikbaar" | Valse waarschuwing bij snel navigeren | Licht `/api/health/storage` **(regressietest)** | console schoon ✔ |
| F-03 | Configuratie controleren → `/api/health/ready` toont de waarheid → gaf `"ready"` terwijl er blokkades waren | Monitoring misleid | Status `not_ready` bij blokkades **(regressietest)** | REL-03 toont nu `not_ready` ✔ |
| F-04 | Werkruimte openen → nette tekst → "Persist roles locally… Supabase/Mailpit", "tokens", een nep-adres `memorialvideo.app/add/…` en een knop "Copy invitation" die niets kopieert | Verwarrend en onbetrouwbaar | Teksten herschreven en vertaald; knop heet nu "Create an invitation link" | WS-01 ✔ |
| F-05 | Knop die nog niet kan → zichtbaar uit → zag er actief uit (geen uitgeschakelde stijl) | Gebruiker klikt zonder resultaat | `.btn:disabled`-stijl | INV-01 ✔ |
| F-06 | Herinnering verwijderen → kan → **er bestond geen verwijderfunctie**; mislukte uploads bleven staan | Verkeerde of kapotte foto blijft voor altijd | Verwijderen met bevestiging; de film blijft geldig **(regressietest)** | DEL-01/02, UP-05 ✔ |
| F-07 | Verwijderde foto via het oude adres → weg → werd nog getoond (200) | Privacy | Media alleen bij een bestaande herinnering, bestand gewist **(regressietest)** | DEL-02 ✔ |
| F-08 | Bestand dat geen foto is uploaden → duidelijke melding → "Upload failed. You can try again." | Opnieuw proberen helpt niet | Melding "type niet ondersteund" (eigenaar en gast) | UP-03/04 ✔ |
| F-09 | Foto's uploaden → jaar onbekend → kregen allemaal het uploadjaar 2026 | Verkeerde jaartallen en hoofdstukken | Jaar leeg laten | UP-02 ✔ |
| F-10 | Gast ververst na het openen van de uitnodiging → verder → "link ontbreekt of is onvolledig" | Gast kan niet bijdragen na verversen | Bestaande gastsessie hervatten | GST-04 ✔ |
| F-11 | "Arrange first film" → film wordt gemaakt → de pagina zei "je kunt weggaan", maar er gebeurde niets zonder extra klikken (één fase per klik) | Familie krijgt nooit een film | Start vanzelf en loopt door tot klaar | FILM-01 ✔ |
| F-12 | Bijdrage op "Keep aside" → niet in de film → **stond toch in de film**; "Add to film" zette de foto niet in een bestaande film; een besluit was niet terug te draaien | Breekt de belofte "niets zonder jouw goedkeuring" | Alleen goedgekeurde bijdragen; beide knoppen passen de film aan en zijn omkeerbaar **(regressietest)** | REV-02/04 ✔ |
| F-13 | Film renderen → geen bestandsnamen → bijschriften "foto5" / "IMG_4412"; hoofdstuktitel altijd Engels | Onwaardig in een herdenkingsfilm | Geen bijschrift als de titel een bestandsnaam is; hoofdstuktitel in de taal van de herdenking **(regressietest)** | REN-06 (frame) ✔ |
| F-14 | **Kritiek.** Betalen → definitieve film zonder watermerk → **de betaalde film droeg "Preview — MemorialVideo"** (ook via de Stripe-route) | Betaald product onbruikbaar | Watermerk-vlag volgt het toegangsrecht, ook bij bestaande films **(regressietest)** | REN-05/06 ✔ |
| F-15 | Kijker ververst of stuurt de link door → werkt → "link onvolledig"; daarnaast technische tekst op de kijkpagina | Familie kan de film niet terugvinden | Link blijft geldig; tekst vertaald (en/nl) | SHR-06/07 ✔ |
| F-16 | **Kritiek.** Dienstbediening → klok loopt, film stopt bij een gemarkeerde spraakpauze → klok bleef op 0:00, automatisch stoppen werkte niet | Toespraken worden overspeeld tijdens de uitvaart | Wachten op de lazy geladen speler | CER-01..04 ✔ |
| F-17 | Gast-demopagina's `/guest/memory`, `/guest/upload`, `/guest/thanks` → niet publiek → bereikbaar, met een knop "verstuur" die niets opslaat | Valse bevestiging | 404 buiten de lokale modus | DEMO-01 ✔ |
| F-18 | Meldingen bij "klaar voor de dienst" in het Nederlands → leesbaar → plaatshouders "NL · output QC failed" (203 stuks in 7 talen); "XB-002" en "QC" in het Engels | Onbegrijpelijk | Nederlands geschreven, andere talen vallen terug op Engels | I18N-01 ✔ |
| F-19 | Technische tekst op Enhance, Studio, Levensverhaal, Account, Film, Share, Editor ("TimelineContract", "COMPLETE", "local pixel ops" …); bibliotheek, uitnodigen, namen en leden alleen Engels | Onprofessioneel en onbegrijpelijk | Herschreven; en/nl | I18N-01 ✔ |
| F-20 | Editorveld "Opening words" → openingstitel → bewerkte in werkelijkheid het bijschrift van het geselecteerde moment | Misleidend | Label "Words for this moment" | ED-02 ✔ |
| F-21 | Muziekpagina in productie → uitleg → foutmelding plus "Try again"; de catalogus gaf een 404 | Lijkt kapot | Rustige uitleg; catalogus antwoordt 200 | console schoon ✔ |

Testscriptfouten, zoals te strikte verwachtingen of timing, heb ik niet als appfout geteld. Waar een eerste automatische controle onterecht faalde, is de uitkomst handmatig bevestigd met een screenshot en dat staat in de matrix vermeld (ENH-02, REN-06, SEC-01/07).

## 5. Resterende beperkingen en open punten

**Releaseblokkades:**
1. **REL-03 — de gehoste omgeving is niet geconfigureerd.** In Vercel ontbreken voor Preview en Production: `CREATOR_SESSION_SECRET`, `SHARE_TOKEN_PEPPER`, `CRON_SECRET`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_SUPPORT_EMAIL` en de Stripe-sleutels. De Supabase-sleutels staan alleen op Production. Gevolg op de preview: "Password sign-in is not available right now" en `/api/health/ready` geeft `not_ready`.
2. **W-05 — er is geen enkele flow getest op de echte omgeving** (Vercel + Supabase-opslag + Upstash + render-worker). GEBLOKKEERD door punt 1 en doordat de preview niet bereikbaar is voor een browser.
3. **A-14 — Stripe testmodus niet getest** (geen testsleutels). Alleen de lokale mock-betaling is getest.
4. **A-30 — de wachtwoord-resetmail niet getest** (Resend niet ingesteld). Alleen de neutrale melding is getest.
5. **I18N-02 — Nederlands niet volledig.** De juridische pagina's zijn volledig Engels; "Ready for the service" op `/share` en het variantenpaneel in de geavanceerde Studio zijn nog Engels. Duits, Frans, Spaans, Portugees, Italiaans en Pools: nieuwe teksten vallen terug op Engels, en de eerdere vertalingen zijn niet door een moedertaalspreker nagekeken.

**Overige geblokkeerde items:**
- **D-03:** echte toestellen, Safari en Firefox niet beschikbaar.
- **REL-04:** foutregistratie niet getest (geen `ERROR_WEBHOOK_URL`).
- **S-24:** magic-link en Supabase Auth niet getest.

**Bekende beperkingen (geen blokkade, wel vermelden):**
- Rate limits werken per serverinstantie.
- Films die vóór deze versie zijn samengesteld, kunnen nog bestandsnaam-bijschriften hebben; de familie kan die in de editor leegmaken.
- De 404-pagina is de standaard Next.js-pagina (Engels, zonder navigatie).
- Familieleden in de werkruimte zijn alleen een lijst, zonder eigen login of rechten (R-06).
- De lokale renderknop in ontwikkelaarsmodus blijft bezet tijdens het renderen.

## 6. Beslissingen voor jou

1. **Muziek in productie.** De catalogus bevat alleen ontwikkeltracks; in productie staat muziek uit, dus films hebben geen muziek. Live gaan zonder muziek, of eerst gelicenseerde muziek regelen?
2. **"Familieleden"-lijst.** Laten zoals het is (alleen een lijst), verbergen, of uitbouwen tot echte medebeheerders?
3. **Juridische teksten en vertalingen.** Laten nakijken (daarna `LEGAL_DRAFT=false`) en de Nederlandse juridische tekst laten opstellen. Wil je voor de lancering alleen Engels en Nederlands aanbieden?
4. **Configuratie en toegang.** Vul de variabelen uit punt 1 in (zelf; ik vul geen geheimen in) en zet Stripe in testmodus. Daarna kan ik dezelfde flows op de gehoste omgeving hertesten.

## 7. Bewijs

- `QA-MATRIX.md`: inventaris (100 items) en alle 139 tests van de releaserun, met screenshots.
- `qa-evidence/run-info.txt`: geteste commit, tijden en exitcodes.
- `qa-evidence/build.log`, `typecheck.log`, `lint.log`, `vitest.log`, `vitest-nonroot.log`.
- `qa-evidence/e2e-prod.log`, `e2e-local.log`, `results-rc.jsonl` (ruwe resultaten van de releaserun), `extra-results.json` (release- en handmatig bevestigde controles).
- `qa-evidence/results-eerste-ronde.jsonl`: resultaten van de eerste ronde, waarin de fouten van §4 zijn gevonden.
- `qa-evidence/shots/`: screenshots en videoframes; `health-prod.json`, `health-local.json`, `text-scan.txt`.

Geheimen en tokens zijn uit het bewijs verwijderd (uitnodigings- en kijktokens vervangen door `[verwijderd]`). De testaccounts gebruiken `example.test`-adressen.

## Wijziging na dit rapport (4 december 2026): één product van €49

Op besluit van de eigenaar verkoopt de app nu één product: Memorialvideo, €49 eenmalig, met film tot 30 minuten. De drie pakketten (€29/€49/€79) zijn verwijderd uit de domeinlogica, de afrekenroute, het betaalpaneel op `/share` en de muziekpagina.

- Vercel heeft nu één prijsinstelling nodig: `STRIPE_PRICE_ID` (`STRIPE_PRICE_LIFE_STORY` werkt nog als reserve). `STRIPE_PRICE_MEMORIAL_TRIBUTE` en `STRIPE_PRICE_FOREVER_LEGACY` zijn vervallen.
- Een film langer dan 30 minuten is niet te koop tot hij is ingekort: de koopknop verdwijnt, de familie krijgt de vraag herinneringen of een lied weg te laten, en de afrekenroute weigert met `409 film_too_long` (ook als iemand de knop omzeilt).
- Oude pakket-ID's in opgeslagen gegevens en Stripe-metadata worden ingelezen als het ene product.
- Unit- en integratietests: 202 geslaagd, 7 overgeslagen (59 bestanden); typecheck en lint schoon. De hosted hertest (fase 9 van het stappenplan) moet dit nog bevestigen met een echte Stripe-testbetaling.
- Muziek: de familie vult zes liedmomenten in (binnenkomst, lied 1 t/m 4, afscheid). De uitvaartonderneming speelt de liedjes af; de app bewaart alleen titel, artiest en eventueel een link. Plannen met de oude drie momenten worden automatisch aangevuld. Spreekpauzes kunnen na elk moment.
- Muziekregie opnieuw ontworpen als "Orde van dienst" met tijdsbalk tot 30 minuten, automatisch opslaan en spreekpauzes tussen de liedjes. Liedjes zoeken gaat via de openbare Apple Music-catalogus (iTunes Search API, geen sleutel nodig): hoes, titel, artiest, album, echte lengte en een fragment van 30 seconden met link naar Apple Music. Spotify kan hier niet: nieuwe apps mogen daar sinds 2025 maar enkele testgebruikers hebben, tenzij ze 250.000 maandelijkse gebruikers hebben. Nog te testen op de echte omgeving: zoeken vanaf Vercel (Apple begrenst het aantal zoekopdrachten per IP-adres; de app bewaart resultaten 30 minuten).
- Eigen nummer in de film, op het ritme (4 december): de familie kan per moment een muziekbestand uploaden (mp3, m4a, wav; maximaal 40 MB) met een verklaring dat ze het nummer zelf heeft en alleen in deze privéfilm gebruikt. De browser meet tempo en maten (eigen ritme-analyse, getest op 60 tot 150 tellen per minuut); "Zet de muziek in de film" legt de nummers achter elkaar onder de film en laat elke foto op een maatgrens wisselen (binnen een halve frame). Lokaal end-to-end getest: upload, analyse (75 tellen per minuut gevonden op een testnummer van 75), montage en render met geluid. Muziekbestanden tellen niet mee als herinneringen en komen niet als beeld in de film. Juridisch: dit is bedoeld voor privéfilms; laat de tekst van de verklaring en de voorwaarden nakijken.
- Liedjes toevoegen, verwijderen en verplaatsen (4 december): de familie kan liedjes toevoegen (maximaal 10 tijdens de dienst), elk moment verwijderen (ook binnenkomst en afscheid, die ze daarna weer kan toevoegen) en liedjes omhoog of omlaag zetten. Labels tellen mee ("Lied 1", "Lied 2", …), spreekpauzes na een verwijderd moment vervallen, en de film volgt de volgorde van de familie. Lokaal getest op desktop en mobiel, inclusief opnieuw laden.

## Wijziging: opslag per herdenking (store v6)

- De opslag is gesplitst: één klein meta-record (index, bestellingen, accounts, gastsessies) en één record per herdenking. Een wijziging aan één herdenking leest en schrijft alleen dat record.
- Werkt op alle drie de backends: lokale bestanden (`.data/store-v6/`), Upstash/Vercel KV (prefix `mv:creator:v6:`, MGET/MSET/DEL) en Postgres (`creator_store`, ids `v6:<key>`).
- Automatische migratie bij de eerste start vanuit het v5-document. Het v5-document blijft ongewijzigd staan als back-up.
- Uitnodigings- en deellinks worden via de index gevonden, zonder alle herdenkingen te laden.
- Gemeten lokaal met 1.000 herdenkingen: ~10 ms per wijziging, ~3 ms per leesactie.
- Tests: `src/server/store-v6.test.ts` (migratie, alleen gewijzigde records, index, verwijderen, gelijktijdige wijzigingen, KV-commando's).

## Wijziging: vergrendeling per herdenking

- Wijzigingen aan verschillende herdenkingen lopen nu tegelijk; alleen wijzigingen aan dezelfde herdenking wachten op elkaar (slot `t:<publicId>`).
- Gedeelde gegevens hebben een eigen slot: `accounts`, `orders`, `guestSessions` en een kort `meta`-slot voor het bijwerken van de index.
- Een globaal slot blijft alleen voor betaal-webhooks en testfixtures; het wacht op alle lopende wijzigingen en houdt nieuwe tegen.
- Tussen Vercel-instanties werkt dit via atomaire Lua-scripts in Upstash/KV (sleutels `mv:store:lock` en `mv:store:lock:k:*`, verlopen na 30 s). Upstash moet `EVAL` en `KEYS` in scripts toestaan; dat is standaard zo.
- Lokaal gemeten: 100 gelijktijdige wijzigingen op 100 herdenkingen 275 ms (was 503 ms). Op KV is de winst groter, omdat netwerkwachttijd niet meer op elkaar wacht.
- Tests: `store-lock.test.ts` (parallel, volgorde, globaal versus per herdenking, genest) en een stresstest in `store-v6.test.ts`.

## Wijziging: film volgt automatisch het ritme na foto-wijzigingen

- Een film met de eigen liedjes van de familie wordt opnieuw op de maat gemonteerd zodra foto's of clips worden toegevoegd, verwijderd, verschoven of vervangen, of zodra de liedjes veranderen. Dat gebeurt centraal bij het opslaan (`keepFamilySongsFilmsInSync` in `store.ts`), dus ook via de herinneringenpagina, "toevoegen aan film" en de editor.
- Een duur die de familie zelf instelt, blijft staan. Alleen wijzigingen aan de volgorde of inhoud zetten de montage opnieuw in gang, zodat er geen lus ontstaat.
- Videoclips krijgen voor elke nieuwe montage hun volle lengte terug, zodat ze niet bij elke montage korter worden. "Zet de muziek in de film" gebruikt dezelfde code (`src/server/family-film-sync.ts`).
- De muziekpagina en de studio vertellen de familie dat dit vanzelf gebeurt.

## Wijziging: vertaling en ontwerp van de overige pagina's

- Nederlands is overal "je/jouw" en "herdenking" (niet "u" of "eerbetoon"), ook in de e-mailteksten en de gereedheidscontrole.
- Vaste Engelse teksten zijn verplaatst naar de catalogus (`src/lib/creator-panels-copy.ts`). Het gaat om: de studio, versies voor andere schermen, voorstellen van familie, de checklist voor de dienst, het downloadpaneel, de privévertoning, de aanmeldcallback, het automatisch opslaan, fouten bij uitnodigingen en kijklinks, en de standaardtekst in de zijbalk.
- Privévertoning las de verkeerde taalcookie (`mv_locale` in plaats van `mv_creator_locale`). De taal wordt nu op de server bepaald.
- Juridische pagina's hebben een Nederlandse versie (concept, ook juridisch te laten controleren). Andere talen tonen de Engelse tekst met een melding.
- Nieuwe paginakop in de stijl van de muziekpagina (`PageHeader`): omslag van eigen foto's, titel, "voor {naam}" en een metaregel. Toegepast op Overzicht, Herinneringen, Je film, Klaar voor de dienst, Levensverhaal, Familie uitnodigen, Studio, Bewerken, Stijlen, Verbeteren en Ceremonie.
- De studio is opnieuw opgebouwd met segmentknoppen, een stapper voor de duur en een genummerde fotostrook. Ook de versies voor andere schermen zijn vernieuwd. De gereedheidscontrole is een rustige lijst met een samenvatting ("Nog 3 dingen te doen"), en wat nog niet gecontroleerd wordt staat ingeklapt.

## Wijziging: zes talen aangevuld (de, fr, es, pt, it, pl)

- Alle ~350 ontbrekende catalogusteksten per taal zijn vertaald (`src/lib/creator-fill-<taal>.ts`, samengevoegd via `creator-locale-fill.ts`). Daaronder vallen de muziekpagina, de studio, de versies voor andere schermen, de voorstellen van familie, delen, het pakket, de privévertoning en de foutmeldingen.
- De gereedheidspunten in `packages/i18n` zijn vertaald, met vriendelijkere labels (zoals "Noch zu tun" in het Duits). De i18n-test die hierop faalde, slaagt nu.
- Losse tekstobjecten in componenten hebben nu alle talen (`src/components/copy/`): filters op Herinneringen, uitnodigingen, wachtwoordherstel, foto's verbeteren, namen van mensen, familieleden en activiteit.
- De gastpagina las de verkeerde taalcookie en kende alleen nl/en. Dat is gelijkgetrokken met de privévertoning.
- Toon per taal zoals de bestaande vertalingen: de Sie, fr vous, es usted, pt formeel (Europees), it tu, pl ty.
- Test `creator-locale-fill.test.ts`: elke sleutel bestaat, alle invulvelden blijven behouden, en er staat geen Engels meer in deze talen.
- Dit zijn conceptvertalingen. Laat ze vóór de lancering in die landen door moedertaalsprekers nalezen, vooral de muziekpagina en "Klaar voor de dienst".

## Wijziging: juridische pagina's in alle talen, zonder conceptmelding

- Privacy, voorwaarden en cookies bestaan nu in alle acht talen (`src/lib/legal-translations.ts` voor de, fr, es, pt, it, pl). Een test controleert dat elke taal dezelfde hoofdstukken en alinea's heeft als het Engels.
- Op verzoek van de eigenaar is de melding "concepttekst, nog niet juridisch gecontroleerd" uitgezet (`LEGAL_DRAFT = false`). Let op: de teksten zijn nog niet door een jurist gecontroleerd, en bedrijfsgegevens (naam, adres, KvK) staan er nog niet in. Met `LEGAL_DRAFT = true` komt de melding terug.
