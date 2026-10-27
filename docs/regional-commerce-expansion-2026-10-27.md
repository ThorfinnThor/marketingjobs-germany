# Weitere direkte Arbeitgeberquellen – 27.10.2026

Ausgangspunkt: 628 eindeutige aktive Stellen bei 283 Arbeitgebern, darunter60 in
Ulm, Neu-Ulm, Stuttgart und Umgebung. Endstand, tatsächlicher GitHub-Import,
Live-Prüfungen und öffentliche Build-Identität werden in `measurements.json` erfasst.

Endgültig veröffentlicht: **652 aktive eindeutige Stellen bei285 Arbeitgebern**,
darunter **67 in der Schwerpunktregion** (vorher60). Die vier neuen Quellen liefern
25 Stellen: Lidl18, Decathlon3, Motor Presse3, Metzler1. Nach Aktualisierung und
Bereinigung der bisherigen Quellen beträgt das Gesamtwachstum netto24. Davon sind
345 Stellen Performance/Growth und verwandte Rollen,307 weitere Marketingrollen.
153 Quellen aktiviert;127/127 im vollständigen Tageslauf erfolgreich,26 derzeit
leere Boards im bestehenden Wochenplan. 289Anfragen/136902ms,160 Tests und45 finale
Live-Prüfungen bestanden.

[Vollständiger täglicher Refresh](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40561831280)
mit Snapshot `a63a124`; zusätzliche DYMATRIX-Prüfung und Veröffentlichung mit
`effef73` über den [abschließenden Deploy](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40562575786).
Cloudflare-Version `64a183e9-c67b-4562-b2ef-acd3c37b67d6`, öffentlicher Build-Hash
`15125addbeafcdb0c9a645dc55ad097a01ea4b98c07ba906a0e475510b37b427`.

| Arbeitgeber | Verifizierte Herkunft | Aktuelle passende Rollen / Abgrenzung |
|---|---|---|
| DECATHLON Deutschland | Shop-Filiale Plochingen → decathlon-karriere.de → joinus.decathlon-karriere.de; dessen tatsächlich verlinkter Client deklariert öffentliche Leseschnittstellen | App Product Marketing mit Growth/UA/CRM-Aufgaben, SEO/GEO Content Writer und Digital Analyst E-Commerce; alle mit tatsächlich angebotenem Arbeitsplatz Plochingen |
| Motor Presse Stuttgart | Gerenderte Corporate-Seite `/karriere/jobsuche/` verlinkt die exakten eigenen MHM-Stellen; vollständige ATS-Liste16offen/16angezeigt | Paid & Projektmanager, Campaign Manager sowie Werkstudent Social Media & Multimedia, jeweils Stuttgart |
| Metzler GmbH | Vollständige native Liste: drei konkrete Stellen plus Initiativbewerbung; tatsächlicher Link und sichtbare Detailidentität | Werkstudent Content-Erstellung/Optimierung, Reutlingen. Schweizer Brand-Shop ist kein Schweizer Arbeitsplatz |
| Lidl | Marketing-Fachbereich verlinkt den genauen Suchfilter; dessen ausgeliefertes Script deklariert GET `/api/v1/search` samt Parametern | Vollständige aktuelle Marketing-/Kommunikationsliste mit36Datensätzen auf vier Seiten; u.a. CRM & Loyalty, GEO/SEO, Marketing Analytics und Retail Media. Tatsächliche Orte Neckarsulm/Bad Wimpfen bleiben außerhalb des lokalen Presets |

## Nachweis und Import

Decathlon: Das öffentlich ausgelieferte Script `client-DdrCed0a.js` beschreibt
`public/v1/careers-site/job-ads` als lesende POST-Suche mit `domainName`, `limit=20`,
`page`, `locale` und `filters.brands`. Die sichtbaren Markenfilter enthalten
Marketing2185, E-Commerce2201, Studenten3401 und Unternehmensgruppe1953. Ihre
35 aktuellen Adress-Postings werden auf zwei vollständigen Seiten gelesen;
externe/aggregierte Anzeigen werden abgewiesen. Der Client dokumentiert auch die
`/de/annonce/`-Routen und den lesenden Detailabruf mit optionalem `addressId`.
Es werden keine Bewerbungsformulare oder privaten Daten aufgerufen.

Die App-Marketingrolle hat drei tatsächliche Standorte: Plochingen, Berlin und
Schwetzingen. Ihre gemeinsame `job_ad_id` weist eine zugrunde liegende Stelle aus;
sie wird einmal gezählt, alle bestätigten Orte bleiben erhalten. Ein fehlender
oder abweichender Identifier, eine fremde Domain, ein geänderter Gesamtzähler oder
eine unvollständige Seite führt zu partial/error und bewahrt den letzten guten
Stand. `republished_at` wird nicht als neues Veröffentlichungsdatum ausgegeben;
das tatsächliche ältere `JobPosting.datePosted` bleibt erhalten.

Lidl: Der eigene Link enthält die Facetten `Communications & CSR` und
`PR & Marketing`; `assets-lica/index-DezKwRen.js` deklariert die API und die
Pagination mit zehn Ergebnissen pro Seite. Alle vier Seiten, stabile Gesamtzahl,
Zähler und eindeutige Stellen-IDs werden geprüft. Originale Aufgaben und Profil
werden vor Benefits abgegrenzt. Administrative `onlineFrom`-/Änderungszeitpunkte
sind keine belegte Erstveröffentlichung. Tatsächliche Enddaten schließen aus.

Motor Presse: Die HTML-Liste nennt sowohl die Gesamtzahl als auch die Zahl der
angezeigten Datensätze. Beide müssen mit sämtlichen eindeutigen Links übereinstimmen.
Originale Aufgaben und Anforderungen werden getrennt von Vorteilen verarbeitet;
aktuelle JobPosting-Fristen bleiben wirksam. Die gemeinsam für Junior/Erfahrene
ausgeschriebene Campaign-Rolle bekommt keine erfundene eindeutige Seniorität.

Metzler: Die sichtbare starke Textzeile und der kanonische Detaillink müssen zur
aktuellen Stellenkarte passen. Die alte WordPress-Artikelzeit ist kein
Veröffentlichungsdatum der Stelle. Produkt-/PIM-Management, Kundensupport und
Initiativbewerbung werden nicht in den Marketingbestand gezählt.

## Qualität und Ortsfilter

Plochingen ergänzt als konkret belegter Standort im Landkreis Esslingen die
bestehende Auswahl „Ulm, Stuttgart & Umgebung“. Neckarsulm und Bad Wimpfen werden
nicht zugeschlagen. Unbekannte Kartenkoordinaten bleiben unbekannt.

Die allgemeine Klassifikation erkennt jetzt deutsche Content-Erstellung/-Optimierung
und Marketing-Strategien mit Bindestrich. Paid-Projektmanager benötigen konkrete
Paid-/Performance-Werbekampagnen in den eigenen Aufgaben; E-Commerce-Analysten
benötigen Conversion-/Customer-Journey- und Marketing-/Webanalyse-Aufgaben.
Loyalty-Titel allein reichen ebenfalls nicht: eigene Aktivierungs-/Segmentierungs-
oder Customer-Journey-Aufgaben sind nötig. Benefits und Unternehmenswerbung können
diese Nachweise nicht ersetzen.

Nicht mitgezählt: Lidls überwiegend kaufmännische Retail-Media-Administration754687
und systemorientiertes Marketingprozess-Praktikum749768; Decathlons gemischte
Membership-Operations-Stelle4656881; Motor Presse Media Specialist446 mit
Pre-/After-Sales-Schwerpunkt. Sie bleiben nachvollziehbar in privatem Review.
Auch DYMATRIX2628189 „Product Owner Loyalty“ bleibt nach Prüfung der aktuellen
Originalaufgaben in Review: Die Stelle entwickelt ein Softwaremodul mit Roadmap
und CRM-Systemintegration und ist keine eigene CRM-/Lifecycle-Kampagnenrolle.

## Weitere Recherche und offene Quellen

Private Recherchebelege für Ulm/Neu-Ulm, Biberach und Stuttgart sind im Backlog
aktualisiert. KaVo Biberach betrifft überwiegend Dynamics-Systembetreuung und
Enablement statt eigenständiger CRM-Kampagnen. Schwäbisch Media hat eine fachlich
passende Lifecycle-Rolle mit Ravensburg-Option; deren ausdrückliche
Privat-/Nichtkommerziell-Klausel verhindert die Freigabe. Teva, Wilken, Carthago und
Lock bleiben wegen ausdrücklicher Nutzungsvorbehalte zurückgestellt; kein Umweg
über Bewerbersysteme. Rapunzels ausdrücklich angebotener aktueller17er-JSON-Feed
hat keine Marketingrolle. LIQUI MOLY liefert keine weitere klare Performance-/CRM-
Stelle. Alte Suchmaschinenanzeigen werden nicht zu aktuellen Jobs umgedeutet.

Nur Fakten, belegte Skill-Tags und eigene kurze Zusammenfassungen werden
veröffentlicht. Originaltexte/Bilder, Recherche-Rohdaten, Backlog und Review bleiben
privat. Die verlinkten aktuellen Impressen und Bedingungen wurden vollständig
gelesen; Motor Presse im gerenderten Browser, weil sein Raw-HTML nur eine React-
Hülle enthält. Es wird keine Volltextlizenz behauptet.

## Betrieb

Weiterhin statisches JSON/HTML, täglicher GitHub-Import03:17UTC. Offene Listen
täglich, neue/geänderte Details sofort, unveränderte Details wöchentlich gestaffelt.
Keine Datenbank, kein KV/D1/R2 und kein kostenpflichtiger Feed. Bestehende TLS-,
SSRF-/Host-, robots-, Zeit-, Parallelitäts- und Größenkontrollen bleiben aktiv.
300Anfragen/acht Minuten pro Import werden nicht erhöht. Das Ziel von1.000
Marketingstellen bleibt offen, solange weniger echte passende Stellen belegt sind.
