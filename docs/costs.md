# Kosten der täglichen JSON-Aktualisierung

Die Laufzeitmessungen stammen vom 25.12.2026. Die historischen Preisbeispiele
vom 27.10.2026 sind keine Prüfung der Cloudflare- oder GitHub-Rechnung.

Die App speichert ihre geprüften Jobs, Firmen und Quellen als JSON-Snapshots im
privaten GitHub-Repository. GitHub Actions importiert täglich um 03:17, 09:17, 15:17 und 21:17 UTC jeweils eine eigene Quellengruppe,
prüft und versioniert Änderungen und baut vollständige HTML-Seiten sowie einen
kleinen JSON-Suchindex. Cloudflare veröffentlicht ausschließlich `dist/` als
Workers Static Assets, ohne Worker-Script, SSR, Datenbank oder Storage-Bindings.

## Cloudflare

Für statische Asset-Abrufe gelten laut aktueller Dokumentation kostenlose,
unbegrenzte Requests und keine zusätzlichen Gebühren für Asset-Speicher.
Es sind weder R2, D1 noch KV notwendig oder aktiviert. Die Cloudflare-Kosten für
diese zusätzliche statische App sind daher im beschriebenen Aufbau 0 USD.
Das sagt nichts über andere kostenpflichtige Dienste im selben Konto aus.

Die Free-Grenzen liegen bei 20.000 Dateien pro Worker-Version und 25 MiB pro
Datei. Der aktuelle Build liegt weit darunter; gemessene Dateianzahl und Bytes
stehen in `measurements.json`. Bei stark wachsender Stellenzahl wird die
Dateianzahl geprüft; das Suchindex-Budget von 500 KB gzip wird bereits im Build
erzwungen. JSON-Dateien zählen als statische Assets ebenso wie HTML und CSS.

## GitHub Actions

Der [zweite Messlauf am 25.12.2026](employer-onboarding-2026-12-25-r2.md)
umfasste vier getrennte Importe mit 377 aktivierten Quellen. Die 311 fälligen
Abrufe von Quellen benötigten zusammen 892 HTTP-Requests in 360,919 Sekunden.
Das entspricht bei unveränderter Laufzeit 180,46 reinen Importminuten in 30 Tagen.
Die letzten drei Quellen und die anschließende Umverteilung kleiner Portale
sind in dieser Messung noch nicht enthalten.

Die zwölf Veröffentlichungen während dieser Runde lieferten einen Median von
29,5 Sekunden für den Snapshot ohne Import und 27,5 Sekunden für das Deployment.
Das Rechenmodell addiert pro Gruppe die Importzeit zum Snapshot, rundet beide
Jobs getrennt auf volle Minuten und rechnet mit vier Deployments pro Tag.
Damit ergeben sich 420 Runner-Minuten in 30 Tagen. Die zwölf Code-Veröffentlichungen
ergeben separat 24 Minuten nach derselben Rundung. Das sind Modellwerte.
Die Nutzung anderer Projekte, seltene Fehler, neue Anzeigen und die tatsächliche
Abrechnung können die monatliche Summe verändern.

## Historisches Rechenbeispiel vom 27.10.2026

GitHub Free umfasst 2.000 Standard-Runner-Minuten pro Monat für private Repos,
GitHub Pro 3.000. Dieses Kontingent wird mit anderen Repositories und Workflows
geteilt. Ohne noch verfügbares Kontingent kostet ein Linux-2-Core-x64-Runner
aktuell 0,006 USD pro Minute. Jeder Job wird einzeln auf volle Minuten aufgerundet.

Der tägliche Import mit Build und Deployment benötigt zwei kurze Jobs. Der verifizierte
508-Job-Stand umfasst 844 statische Dateien mit zusammen rund 5,25 MB.
Der gemessene Import benötigte 197 Requests in 88,314 Sekunden. Unveränderte Details
und leere Quellen werden wöchentlich gestaffelt geprüft; Tageslaufzeiten variieren. Die
gemessenen Joblaufzeiten sind 106 Sekunden für Import/Prüfung und 30 Sekunden für
das erfolgreiche Deployment. Das ergibt aufgerundet 2 + 1 = 3 Minuten pro Lauf,
also **93 Minuten für 31 tägliche Läufe**. Innerhalb des noch verfügbaren
Kontingents: 0 USD zusätzlich. Bei vollständig aufgebrauchtem Freikontingent:
93 × 0,006 = **0,558 USD pro 31 Tage** für diese Runner-Läufe. Bei einer früheren Veröffentlichung
musste ein Cloudflare-Upload einmal wiederholt werden; dessen fehlgeschlagener Job
verbrauchte zusätzlich eine gerundete Minute. Messungen und Projektionen stehen
in `measurements.json`. Zusätzliche PR-Prüfungen, manuelle Refreshes und
Code-Deployments kommen gesondert hinzu. Laufzeitprojektionen sind keine Abrechnung.

Es werden keine dauerhaften Workflow-Artefakte hochgeladen. Die versionierten
JSON-Dateien sind Git-Repository-Dateien und keine Actions-Artefakte. Der kleine
npm-Abhängigkeitscache nutzt das bestehende Cache-Kontingent; dessen Kontostand
wurde nicht ausgelesen. Es wurden keine kostenpflichtigen Kontingente aktiviert.

## Warum JSON ausreicht

Für tägliche, überwiegend gelesene Stellen-Snapshots ist dieser Aufbau passend:
JSON als Datenhaltung, statisches HTML für schnelles Laden und Suchmaschinen,
JSON für die Browser-Suche. Es fallen keine Datenbank-Lese-/Schreiboperationen
pro Seitenbesuch an. Ein späterer Bedarf an Benutzerkonten, Bewerbungen oder
sekundengenauen Schreibzugriffen müsste gesondert bewertet werden.

Quellen:

- [Cloudflare Static Assets: Billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Cloudflare: Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [GitHub: enthaltene Kontingente](https://docs.github.com/en/billing/reference/product-usage-included)
- [GitHub: Actions-Abrechnung](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [GitHub: Runner-Preise und Rundung](https://docs.github.com/en/billing/reference/actions-runner-pricing)
