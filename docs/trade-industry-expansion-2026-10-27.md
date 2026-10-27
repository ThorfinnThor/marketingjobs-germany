# Direkte Arbeitgeber aus Handel und Industrie – 27.10.2026

Erweiterung auf Basis von 613 eindeutigen aktiven Stellen (56 in der gemeinsamen
Region Ulm, Neu-Ulm, Stuttgart und Umgebung). Endgültige Zahlen, Live-Prüfung,
Build-Hash und tatsächliche Importkosten stehen in `measurements.json`.

Veröffentlicht und live geprüft: **628 aktive eindeutige Jobs bei 283 Arbeitgebern**,
darunter **60 in der Schwerpunktregion** (vorher56). Die fünf neuen Quellen liefern
sechs Stellen; der anschließende vollständige Refresh der bisherigen Quellen erhöht
den Gesamtbestand netto um weitere neun. Insgesamt also15 mehr als zuvor613.
338 Stellen gehören zum Schwerpunkt Performance/Growth und verwandten Rollen.
149 Quellen sind aktiviert; 123 wurden in diesem täglichen Lauf abgerufen und alle
123 waren erfolgreich. 26 aktuell leere Boards folgen dem bestehenden Wochenplan.
275Anfragen/130484ms, 151 Tests und40 Live-Prüfungen bestanden.
[Erfolgreicher Refresh und Deploy](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40550415992).
Code `f80e343`, Snapshot `6e3e066`, Cloudflare-Version
`f73235dc-b30e-4a28-aec7-807021fd0632`; öffentlicher Build-Hash
`17e77ebfcb446e2c4d3630b3764a43642e379f8491f8322873fdeb7f339ed1b8`.

| Arbeitgeber | Nachgewiesene Quelle | Aktuell passende Stellen | Tatsächlicher Arbeitsort |
|---|---|---|---|
| Versandhaus Walz | Arbeitgeberliste plus ausdrücklich angebotener Atom-Feed; 38 vollständige Einträge | Performance Marketing Manager; Werkstudent Social Media Marketing mit Paid-Social-Aufgaben | Bad Waldsee |
| Emil Frey Deutschland / Schwabengarage | Arbeitgeber verlinkt `jobs.feed.json`; DataFeed mit 219 vollständigen Einträgen | Assistenz Werbung/Marketing, Teilzeit | Neu-Ulm |
| STIHL | Deutsche Arbeitgeberliste und ihr tatsächlich verlinktes Joblisting-Script; fünf Seiten, insgesamt 144 Einträge | Praktikum E-Mail Marketing & Automation | Waiblingen |
| SchwörerHaus | Vollständige native Arbeitgeberliste mit 46 Stellenkarten und Originaldetail | Online Marketing Manager/Content Creator, Schwerpunkt Social Media | Hohenstein-Oberstetten |
| Hama | Offizieller Unternehmenslink zum Karriereportal; initialisierte öffentliche JSON-Liste mit 23 Einträgen | Teamleitung Social Media | Monheim, Bayern |

Die sechs Stellen werden jeweils einmal gezählt. Hohenstein-Oberstetten und Monheim
werden nicht der lokalen Schwerpunktregion zugeschlagen. Bad Waldsee bleibt Bad
Waldsee; es wurde keine neue Stelle in Biberach an der Riß belegt. Eine explizite
Bayern-Angabe bei Hama ist ein Bundesland, kein Ländercode für Belarus.

## Herkunft und Veröffentlichung

Die genauen Arbeitgeberlinks, Endpoints, Hostfreigaben, Prüfzeitpunkte und
Bedingungsbelege liegen privat in `data/sources.json` und im Recherchebacklog.
Es werden nur sachliche Metadaten und eigene kurze Zusammenfassungen veröffentlicht.
Originale Aufgaben/Anforderungen dienen vorübergehend zur Einordnung und zur
beleggebundenen Skill-Erkennung. Originalbeschreibungen, Bilder und Layout werden
nicht weiterveröffentlicht. Walz bietet den Atom-Feed ausdrücklich an; dessen
Originalzusammenfassungen und Änderungszeitpunkte werden verworfen. Die allgemeinen
Urheberrechtsklauseln von Walz und SchwörerHaus sind keine freie Textlizenz.

STIHL: Die deutsche Seite enthält den tatsächlichen `data-page-path`. Das verlinkte
Script bildet daraus `.corporatejoblisting.json` mit `limit=30` und Seitenoffset.
Importiert werden nur die so belegten Seiten und ihre wörtlichen Bewerbungslinks.
Bewerbungsformulare werden weder aufgerufen noch abgeschickt. Die US-Suche wird
nicht als deutsche Stellenquelle verwendet. `creationDate` ist kein belegtes
Veröffentlichungsdatum. Beim Hama-Feld `demandDate` gilt dasselbe.

## Ausschlüsse und Aktualität

- Walz-Anzeige 2946 antwortet mit HTTP410; der aktuelle Performance-Treffer hat die
  neue Stellen-ID2954. Keine Wiederbelebung einer alten Suchmaschinenanzeige.
- STIHL58330 enthält CRM im Titel, betrifft aber Wissensmanagement und IT-Support
  (Confluence, SharePoint, ServiceNow). Sie bleibt mit konkretem Grund in Review.
- Schulische Ausbildung und duales Studium werden nicht als Marketingjobs gezählt.
- SchwörerHaus liefert bei leerem ACF-Fristfeld exakt `1970-01-01`, vor dem
  belegten Veröffentlichungsdatum2026. Nur dieser genaue Platzhalter wird als
  unbekannt behandelt. Tatsächliche abgelaufene Fristen schließen weiterhin aus.
- Würth: offizielle Liste liefert403. Kein Proxy, keine Änderung des User-Agent,
  kein geratener API-Zugang; vorerst nicht angebunden.
- Inhofer und AL-KO bleiben wegen ausdrücklicher Nutzungs-/Kopierbeschränkungen
  zurückgestellt. Kein Umweg über ihre Bewerbersysteme.
- Häussler/Backdorf: der tatsächlich verlinkte Social-Media-Praktikumsdetailpfad
  antwortet404. Keine erfundene Ersatz-URL und keine veröffentlichte Stelle.

## Betrieb und Prüfungen

Bestehender täglicher GitHub-Import um03:17UTC mit statischen JSON-/HTML-Dateien.
Offene Listen täglich, unveränderte Detailseiten wöchentlich gestaffelt; neue oder
geänderte Details sofort. Roboterregeln, TLS, SSRF-/Hostschutz, maximal drei globale
und eine Anfrage pro Host, mindestens eine Sekunde Abstand, 300Anfragen/acht Minuten
bleiben unverändert. Vollständige Zähler, stabile Gesamtzahl und eindeutige IDs
sichern Feed-/Seitenimporte ab; Fehler erhalten den letzten guten Snapshot.

Neue Regressionstests prüfen echte Identitäten, Vollständigkeit/Pagination,
Atom-/HTML-Abgleich, HTTP410, Trainingsausschluss, die CRM-Fehlzuordnung,
Arbeitsorte, Fristen und den Ausschluss von Benefit-Text aus Skill-Belegen.
Die deutsche Aufgabenformulierung „Werbeanzeigen“ gilt jetzt ebenso als konkrete
Werbeaufgabe wie „Ads“; eine Nennung ausschließlich in Benefits reicht nicht.

Keine Datenbank, kein KV/D1/R2 und kein kostenpflichtiger Feed hinzugefügt.
Veröffentlicht wird ausschließlich `dist/`; Quellzustände, Backlog, Review,
Recherche-Rohdaten und Zugangsdaten bleiben privat. Das Ziel von 1.000 echten
Stellen bleibt offen und wird nicht mit Dubletten oder fremden Arbeitsorten gefüllt.
