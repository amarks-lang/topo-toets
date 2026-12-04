# Topo Toets

Online topotoetsen voor groep 5/6 (De Linde): alle provincies + Nederland, voor groep 5 en groep 6.

| Pagina | Voor wie | Wat |
|---|---|---|
| `toets.html` | leerling | Inloggen met klascode + voornaam + eigen code van 4 cijfers, toets maken, één keer inleveren |
| `oefenen.html` | leerling | Oefenen zonder login, met leerkaart en direct nakijken |
| `leerkracht.html` | leerkracht | Toetsen open/dicht zetten, vragen uitzetten, live resultaten, antwoorden goed/fout zetten, poging wissen, cijferoverzicht, export naar Excel (csv) |

Leerling-logins en klassen zijn **dezelfde als bij de plus-opdrachten**: de app gebruikt het Firebase-project `plusopdrachten`.

## Eenmalig instellen
1. **Regels**: Firebase console → project `plusopdrachten` → Firestore Database → Regels. Vervang alles door de inhoud van `firestore.rules` en klik op Publiceren. De regels van de plus-opdrachten staan er ongewijzigd in; alleen het blok *Topo Toets* is nieuw.
2. **GitHub Pages**: repo → Settings → Pages → Branch `main` / `root`.
3. Klaar. Het domein `amarks-lang.github.io` staat al bij de geautoriseerde domeinen.

## Een toets afnemen
1. Open `leerkracht.html`, log in met je schoolaccount, kies de klas.
2. Kies groep 5 of 6, klik op de provincie en zet **Toets staat open** aan. Bij een combinatieklas zet je de groep 5- én de groep 6-versie open.
3. Optioneel: vink vragen uit die je niet wilt toetsen, en kies wat de leerling na het inleveren ziet.
4. Leerlingen openen de link (staat bovenaan de leerkrachtpagina, met de klascode erin), loggen in en kiezen hun toets.
5. Zet de toets weer **dicht** als iedereen klaar is.

## Op een telefoon
Op een smal scherm (telefoon) gaat de toets automatisch in de stand **één vraag tegelijk**: de kaart zoomt naar de pin van de vraag, en het invulveld staat vast onderaan, boven het toetsenbord. Met ◀ ▶ of Enter ga je naar de volgende vraag. Tik op een pin om naar die vraag te springen. Met ☰ zie je alle vragen en kun je inleveren. Schuif met één vinger, zoom met twee. Bij oefenen wisselt 👀 tussen de lege kaart en de leerkaart.
Op de computer kan het ook met de knop **🎯 Eén vraag tegelijk**. De keuze wordt per apparaat onthouden.

## Nakijken
- Hoofdletters, accenten, streepjes en schrijfwijzen als *Den Bosch* of *Sint Pietersberg* worden goed gerekend.
- **Kleine spelfout = goed** (aan/uit per toets): één letter fout (lange namen: twee) telt als goed en krijgt het label *bijna*.
- Klik op een leerling om per vraag **goed/fout** om te zetten. Het cijfer verandert direct mee.
- Cijfer = 1 + 9 × (goed / totaal).
- **⚠ weg**: de leerling is tijdens de toets naar een ander tabblad of venster gegaan (aantal keer en seconden).
- **Wis poging**: de leerling kan de toets dan opnieuw maken.

## Inhoud van de toetsen
Elke toets vraagt alles wat op de leerkaart van die groep staat: plaatsen (rode stippen), wateren en gebieden. Wil je minder vragen, vink ze dan uit bij de toets.
De data staat in `data/toetsen.json`, de kaarten in `images/` (`-blind` = toetskaart, `-label` = leerkaart).

## Privacy
- Alleen voornamen en antwoorden, opgeslagen in de EU-regio (hetzelfde project als de plus-opdrachten).
- Leerlingen kunnen geen namen, codes of resultaten van anderen opvragen.
- Inleveren kan alleen als de toets open staat, en maar één keer. Daarna kan de leerling niets meer veranderen.

## Testen zonder database
Zet `?demo=1` achter een adres (bijv. `leerkracht.html?demo=1`). Alles blijft dan in je eigen browser; de klascode is `demo`.

## Updates
GitHub Pages laat browsers bestanden tot 10 minuten bewaren. Pas je een `.js`-bestand aan, verhoog dan overal het versienummer (`?v=4` → `?v=5`).

Kaarten: topomania.net
