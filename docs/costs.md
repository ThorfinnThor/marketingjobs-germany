# Kosten der täglichen JSON-Aktualisierung

Stand: 27.10.2026. Dies beschreibt die Architektur und Listenpreise, keine Prüfung
der gesamten Cloudflare-/GitHub-Rechnung des Kontos.

Die App speichert ihre geprüften Jobs, Firmen und Quellen als JSON-Snapshots im
privaten GitHub-Repository. GitHub Actions importiert täglich um 03:17 UTC,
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

GitHub Free umfasst 2.000 Standard-Runner-Minuten pro Monat für private Repos,
GitHub Pro 3.000. Dieses Kontingent wird mit anderen Repositories und Workflows
geteilt. Ohne noch verfügbares Kontingent kostet ein Linux-2-Core-x64-Runner
aktuell 0,006 USD pro Minute. Jeder Job wird einzeln auf volle Minuten aufgerundet.

Der tägliche Import mit Build und Deployment benötigt zwei kurze Jobs. Die
aktuelle Messung, die Projektion für 31 tägliche Läufe und der Betrag bei komplett
aufgebrauchtem Freikontingent werden nach dem vollständigen Live-Test in
`measurements.json` dokumentiert. Zusätzliche PR-Prüfungen, manuelle Refreshes und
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
