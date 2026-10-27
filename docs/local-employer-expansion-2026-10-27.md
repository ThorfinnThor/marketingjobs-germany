# Ulm und Biberach: zusätzliche direkte Arbeitgeberquellen

## Neue Quellen und tatsächliche Stellen

| Arbeitgeber | Vollständige Quelle | Aktive passende Stellen | Ortsbeleg |
|---|---|---:|---|
| Carnegiea | [Eigene Karriereseite](https://carnegiea.de/career), neun sichtbare Karten mit konkreten BITE-Links | 2 | Beide Detail-JobPostings nennen Biberach an der Riß, 88400, Deutschland |
| ZwickRoell | [Eigenes Stellenportal](https://career.zwickroell.com/), 40 sichtbare Anzeigen ohne Pagination | 1 | Anzeige und JobPosting nennen Ulm, Deutschland |
| ShopDirect / Bohnacker Ladeneinrichtungen | [Eigene Karriereseite](https://www.shopdirect-online.de/ueber-uns/karriere/), sieben tatsächliche Inline-Anzeigen | 2 | Deutscher Büro-/Präsenzkontext; individuelle Stadt nicht angegeben |

Carnegiea veröffentlicht einen **Amazon Ads Performance Marketer** und einen
**Marketing Manager**. Die zwei E-Commerce-Projekt-/Accountrollen werden trotz
Zusammenarbeit mit Performance Marketing nicht als eigene Performance-Stellen
gezählt. Sie bleiben mit konkretem Grund in der privaten Review-Datei.

ZwickRoells **Teamleiter Sales Support & Marketingkommunikation** übernimmt eigene
Kampagnen, Lead Nurturing, CRM-Nachverfolgung und deren Erfolgsmessung. Wegen des
gemischten Aufgabengebiets bleibt diese Stelle unter weiterem Marketing, mit
belegten CRM-/Leadgenerierungs-Skills. Allgemeine Sales-/CRM-Stammdatenrollen
bleiben ausgeschlossen. Eine enge Aufgabenprüfung schützt diese Abgrenzung.

ShopDirect veröffentlicht einen **Performance Marketing Manager** mit Google Ads,
Tracking, A/B-Tests und Budgetverantwortung sowie einen **Werkstudenten Content
Marketing** mit SEO. Blaubeuren steht nur als Hauptsitz auf der Karriereseite.
Deshalb bleibt die individuelle Stadt **null**; diese zwei Stellen erhöhen weder
den Ulmer noch den gemeinsamen Regionalzähler. Ausbildung, Sortimentspflege,
Customer Care und New Business werden nicht mitgezählt. Das SEO-Praxissemester
hat keinen ausreichend eindeutigen Marketingbezug im Titel und erhöht den
Bestand ebenfalls nicht.

## Technische und inhaltliche Prüfung

- Nur die sichtbaren aktuellen Listen liefern Identitäten. Carnegieas veraltete
  Marketplace-Beispiele im Listen-JSON-LD werden vollständig ignoriert.
- Carnegieas Detail-Hash, kanonische URL, sichtbarer Titel und strukturierter
  Titel werden verglichen. Die längere Werkstudenten-Titelvariante ist eng geprüft.
  Tatsächliche Veröffentlichungs-/Ablaufdaten bleiben erhalten.
- ShopDirect benutzt ausschließlich bereits vorhandene DOM-IDs `heading9` und
  `heading14`. Es werden keine Quellfragmente erfunden. Dadurch bleiben beide
  Anzeigen auf derselben echten Karriereseite getrennt und prüfbar.
- Neue Templates prüfen Vollständigkeit, abgeschnittene Karten, doppelte IDs,
  unzulässige Hosts, neue Pagination und Aufgaben-/Profilgrenzen. Fehler behalten
  den letzten guten Snapshot. Runtime-Robotsprüfung erfolgt für jeden Ursprung.
- Nur Fakten, eigene kurze Zusammenfassungen und belegte Skills werden
  veröffentlicht. Originalbeschreibungen, Bilder und Gestaltung werden nicht
  übernommen; Rohseiten bleiben im ignorierten lokalen Arbeitsverzeichnis.

## Bedingungen und weitere Recherche

Carnegieas [Impressum](https://carnegiea.de/imprint) identifiziert den Arbeitgeber;
die [AGB](https://carnegiea.de/agb) betreffen B2B-Kundenaufträge und deren
vertrauliche Unterlagen. ZwickRoells
[Karriereimpressum](https://career.zwickroell.com/impressum.html) und
[Firmenimpressum](https://www.zwickroell.com/de/impressum/) schützen insbesondere
urheberrechtliche Texte und Medien. ShopDirects
[Impressum](https://www.shopdirect-online.de/rechtliche-informationen/impressum/)
schützt ebenfalls vom Autor erstellte Texte und Medien, seine
[AGB](https://www.shopdirect-online.de/rechtliche-informationen/agb/) regeln den
Warenhandel. Daraus wird keine Volltextlizenz abgeleitet. Bei diesen drei Quellen
wurde keine gesonderte Daten-/Automationssperre oder pauschale Beschränkung der
öffentlichen Fakten auf private Nutzung festgestellt. Freigabe ausschließlich
für begrenzte Metadaten und eigene Zusammenfassungen.

Weitere aktuelle Arbeitgeberprüfungen stehen privat im Backlog. Sailer hat ein
ausdrückliches Verbot automatischer Datennutzung/Verzeichnisse; HARTMANN und RSU
bleiben wegen ihrer weitergehenden Nutzungsbeschränkungen zurückgestellt.
Einzelne indexierte PDFs oder noch lesbare Details ohne aktuelle Listenmitgliedschaft
(etwa bendl oder vomFASS) werden nicht gezählt. Für Neu-Ulm wurde in dieser Runde
keine zusätzliche freigegebene passende Stelle bestätigt.

Ravensburger hat einen konkreten Performance-Kandidaten. Der tatsächlich von der
Karriereseite geladene Kategorien-Loader liefert derzeit eine Fehlerplatzhalterdatei;
ein vollständiger aktueller Runtime-Import wurde deshalb noch nicht freigegeben.

## Betrieb

JSON und statische Dateien bleiben erhalten. Offene Quellenlisten werden täglich
um **03:17 UTC** aktualisiert; neue/geänderte Details sofort, unveränderte Details
gestaffelt wöchentlich. Doppelte URLs, Firmen-/Titel-/Ortskombinationen und
belegte gemeinsame Positions-IDs zählen einmal. Ablaufdaten, wiederholtes
vollständiges Fehlen und die Zehntages-Frist entfernen unbestätigte Anzeigen.
Die bestehenden Limits von **300 Requests / acht Minuten** bleiben unverändert.
Kein bezahlter Feed und keine neue Datenbank oder Cloudflare-Speicherinstanz.

166 Offline-Tests bestanden, darunter sechs neue Tests für diese Quellen und die
eng begrenzte Aufgabenprüfung. Finale Veröffentlichungsdaten und 49 bestandene
Live-Prüfungen sind in `measurements.json` dokumentiert.

## Veröffentlichter Stand

659 eindeutige aktive Stellen bei 289 Arbeitgebern, davon 349
Performance/Growth und verwandte Rollen. 70 Stellen in der gemeinsamen
Region; 2 tatsächlich Biberach an der Riß,
13 Ulm und 6 Neu-Ulm. Das Ziel von 1.000 bleibt unerreicht.

[Erfolgreicher vollständiger Aktualisierungslauf](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40585591247):
295 Requests, 134273ms,
130/130 versuchte Quellen erfolgreich,
0 fehlgeschlagen. 49 Live-Prüfungen bestanden.
Cloudflare-Version: 2e12e2a9-877f-4cb3-ae18-f53c6fb2c84a.
