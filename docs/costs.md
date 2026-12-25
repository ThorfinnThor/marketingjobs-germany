# Kosten der täglichen JSON-Aktualisierung

Die Laufzeitmessungen stammen vom 25.12.2026. Die historischen Preisbeispiele
vom 27.10.2026 sind keine Prüfung der Cloudflare- oder GitHub-Rechnung.

Die App speichert ihre geprüften Jobs, Firmen und Quellen als JSON-Snapshots im
privaten GitHub-Repository. GitHub Actions importiert täglich um 00:17, 03:17, 06:17, 09:17, 12:17, 15:17, 18:17 und 21:17 UTC jeweils eine eigene Quellengruppe,
prüft und versioniert Änderungen und baut vollständige HTML-Seiten sowie einen
kleinen JSON-Suchindex. Cloudflare veröffentlicht ausschließlich `dist/` als
Workers Static Assets, ohne Worker-Script, SSR, Datenbank oder Storage-Bindings.

## Cloudflare

Laut [Cloudflare](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) sind Abrufe statischer Assets kostenlos und unbegrenzt.
Der Atlas benötigt weiterhin weder R2, D1 noch KV. Es gibt keine zusätzliche Datenbank und keine separate Buchung für JSON-Speicher.
Das sagt nichts über andere kostenpflichtige Dienste im selben Konto aus.

Die [Grenzen im Free-Tarif](https://developers.cloudflare.com/workers/platform/limits/) liegen bei 20.000 Dateien pro Worker-Version und 25 MiB pro Datei.
Der [gemessene Build](employer-onboarding-2026-12-25-r6-measurements.json) umfasst 4.393 Dateien. Die größte ist 943.756 Byte groß. Das Budget für den Suchindex liegt bei 500.000 Byte gzip. Das aktuelle Ergebnis beträgt 86.498 Byte.

## GitHub Actions

Im [sechsten Messlauf am 25.12.2026](employer-onboarding-2026-12-25-r6.md)
verarbeiteten die acht lokalen Einzelmessungen alle 614 fälligen Quellen von 679.
64 leere Listen und eine frische Quelle waren noch nicht fällig. Insgesamt gab es
1.880 Anfragen in 669,697 Sekunden. Das entspricht hochgerechnet 334,85 Minuten
reiner Importzeit bei 30 täglichen Durchläufen. Die 45 Quellen der Gruppe
`corporate` benötigten davon 67,405 Sekunden oder hochgerechnet 33,70 Minuten im Monat.

Sechs erfolgreiche GitHub-Läufe mit Code-Änderungen ergaben im Median
32 Sekunden für die Prüfung ohne Import und 30 Sekunden für das Deployment.
Für die Projektion wird je Gruppe die gemessene Importzeit um diese 32 Sekunden erhöht.
Dazu kommt je ein eigener Deployment-Job. Mit [Aufrundung pro Job](https://docs.github.com/en/billing/reference/actions-runner-pricing)
ergeben sich 27 Runner-Minuten pro Tag und **810 Minuten für 240 geplante Läufe in 30 Tagen**.
Die sechs Code-Veröffentlichungen dieser Runde ergeben separat zusammen zwölf gerundete Minuten.
Das ist eine Modellrechnung aus lokalen Importen und beobachteten Workflow-Laufzeiten. Umfang,
Fehler, Cachezustand, weitere Code-Deployments und Laufzeiten auf GitHub können abweichen.

Die tatsächliche Abrechnung, verbleibende Freikontingente und weitere
PR-Läufe sind hierin nicht geprüft. Die Werte sind keine Kostengarantie.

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
