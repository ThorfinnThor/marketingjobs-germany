# MarketingJob Atlas

## Sechste Veröffentlichung vom 25.12.2026 (UTC)

[1.112 aktive Stellen bei 558 Arbeitgebern](https://marketingjob-atlas-de.shuu9599.workers.dev/jobs/). Hinzugekommen sind 30 Stellen bei 26 Arbeitgebern. Eine abgelaufene Anzeige entfiel. Von den 29 reinen Vollzeitstellen betreffen 15 Performance Marketing, zwei Growth, vier CRM, fünf bezahlte Werbung und drei E-Mail-Marketing oder Automation.

Ulm hat zwei neue Treffer. RSU bietet Vollzeit, Rossi auch Teilzeit. Weitere Vollzeitstellen gibt es bei Welzhofer im Kreis Günzburg und HÜBNER-LEE bei Memmingen. Die Remote-Stelle bei Everlast hat keine verpflichtende Präsenz in Biberach oder Ulm.

Die 26 neuen Direktquellen laufen täglich um 00:17 UTC. Von 679 aktivierten Quellen waren in den acht Testläufen 614 fällig, alle erfolgreich. Der Import prüft jetzt bei einer Zähldifferenz im Partnerfeed die fehlende Stelle einzeln. 416 Offline-Tests bestanden. Verifizierte Betreiberangaben bleiben offen.

[Prüfbericht](docs/employer-onboarding-2026-12-25-r6.md) · [Cloudflare-Veröffentlichung](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/51867035048) · [Vorheriger Stand](docs/employer-onboarding-2026-12-25-r5.md)

## Frühere Stände

## Arbeitgeber-Onboarding, 06.12.2026

13 zuletzt genannte Arbeitgeber geprüft: Wiedenmann, centrotherm und SÜDPACK als Quellen aktiviert, auch ohne aktuelle Marketingtreffer. Sieben ausdrückliche Nutzungsbeschränkungen, drei technische Blocker bleiben dokumentiert. Rentschler ist weiterhin nicht aktiv. Neue Social-Media-/E-Learning-Stelle in Blaubeuren; aktueller geprüfter Gesamtbestand692. Keine aktuelle Marketingstelle als Onboarding-Voraussetzung. Für die drei neuen Quellen tägliche leere Wiederentdeckung markiert, unveränderte Budgets. Wiedenmann PDF-Entdeckung meldet neue Marketing-PDFs zur Detailprüfung; keine automatische ungeprüfte Veröffentlichung.

213 Tests und11 Live-Prüfungen bestanden. [Audit](docs/employer-onboarding-2026-12-06.md) · [Veröffentlichung](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/47654183158)

## Aktueller Nachtrag: süddeutsche Arbeitgeber, 02.12.2026

Drei neue direkte Quellen: EVO Fitness3 und Acture1 in München, PAFORY4 in Stuttgart. Acht zusätzliche eindeutige Stellen, davon zwei Performance-Marketing und sechs breitere Marketingrollen. Live-Bestand 763 bei393 Arbeitgebern;175 aktivierte/176 konfigurierte Quellen,412 dokumentierte Kandidaten. 204 Offline-Tests und19 gezielte Live-Prüfungen bestanden. Täglich03:17UTC, JSON ohne zusätzliche Datenbank.

[Audit](docs/south-expansion-2026-12-02.md) · [Veröffentlichung](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/46933369285)

## Aktueller Nachtrag: Müller, 02.12.2026

Zwei aktuelle direkte Müller-Marketingstellen in Ulm ergänzt: stellvertretende Teamleitung Marketing/Kampagnenmanagement und Junior Trade Marketing/Printmedien. Vollständige aktuelle deutsche BITE-Liste822, passende2. Alter Nullstand vom Oktober ist überholt. Alte leere Quellen konnten wegen Bevorzugung offener Quellen im globalen Budget verhungern; Sortierung jetzt ältester erfolgreicher Abruf zuerst, offene Quellen nur bei Gleichstand. Unveränderte Auswahl-/Rate-/Budget-/Fristen-/Dublettenregeln. 202 Tests und 11 gezielte Live-Prüfungen bestanden. Insgesamt 755 aktuelle eindeutige Stellen im verifizierten Live-Index.

[Audit](docs/mueller-2026-12-02.md) · [Veröffentlichung](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/46928751472)

Statischer Deutschland-Atlas für Marketing-Stellen aus geprüften Arbeitgeberquellen und freigegebenen Jobfeeds.
Node 24 LTS für Import/Tests/Build, Vanilla JS/CSS im Browser. Keine Datenbank und
kein Produktionsserver. Ein privates Repository macht die Website nicht privat.

Archivstand vom 28.10.2026 mit **677 eindeutigen aktiven Jobs bei
299 Arbeitgebern**, davon 358 Performance/Growth und verwandte Rollen.
172 aktivierte Quellen, täglich 03:17 UTC, Ulm/Stuttgart-, München/Umgebung-, Süddeutschland- und Skillfilter.
201 Tests und 70 Live-Prüfungen bestanden; Quellenabgleich mit gezielten Nachprüfungen veröffentlicht.
**Das neue Ziel von 1.000 echten Jobs ist noch nicht erreicht.**
[Live-Jobs](https://marketingjob-atlas-de.shuu9599.workers.dev/jobs/) ·
[Verifizierte Veröffentlichung](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40729853124) ·
[Quellenprüfung und offene Zugänge](docs/source-expansion-1000.md).

Neu: Bergzeit, LODENFREY, TeamViewer, Vitafy, Scompler und New Flag. Elf direkte
Stellen, zwei bekannte Feed-Dubletten zusammengeführt, plus eine neue Serviceplan-Stelle:
zehn zusätzliche Jobs. 83 bestätigte Jobs in Ulm/Stuttgart und Umgebung;
122 im neuen Filter München & Umgebung, jeweils eindeutige Stellen.
[Neue Quellen und offene Prüfungen](docs/southern-employers-round6-2026-10-28.md).

## Installation und Vorschau

Node aus `.node-version`, dann:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run validate:data
npm run build
npm run check:budget
npm run dev
```

Vorschau: `http://localhost:4174`, alternativ `PORT=4187 npm run dev`.
Normale Tests und Builds crawlen nicht. Bei einem lokalen CA-Problem den korrekten
Truststore per `NODE_EXTRA_CA_CERTS` angeben; TLS-Prüfung nicht abschalten.
Auf diesem Mac war `NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem` nötig.

## Quellen und Aktualisierung

```sh
npm run ingest
npm run validate:data
npm test
SITE_URL=https://TATSAECHLICHE-WORKER-ORIGIN npm run build
npm run check:budget
```

Registry und letzter guter Stand liegen unter `data/`; unsichere Treffer in
`review.json`, 410 dokumentierte Kandidaten in `company-backlog.json`. Keine
Roh-HTML-Archive. Vollbeschreibungen werden nur vorübergehend verarbeitet;
veröffentlicht werden Fakten und eigene Kurzfassungen. Unbekanntes bleibt null.

Onboarding: offizielle Firma -> exakten ATS-Link belegen (auch konkrete offizielle
JS-Konfiguration möglich), robots und Bedingungen prüfen, Endpoint/DE-Bezug testen,
Status/Blocker/Beleg/Prüfdatum dokumentieren. Firma und Quelle eintragen, exakte
Hosts erlauben, Offline-Fixture für neue aktive Adapter ergänzen. Aktivierung
erfordert `approval: "metadata-only-approved"`, offizielle Verlinkung sowie
Endpoint- und Bedingungs-Prüfdatum. Bei Unsicherheit zurückstellen. Öffentliche
Erreichbarkeit ist keine Volltextlizenz und keine pauschale Rechtsfreigabe.

Aktiv: 172 aktivierte Quellen über Personio XML, das beobachtete Personio-HTML-
Template, die öffentliche Ashby Posting API und die Greenhouse Job Board API.
Dazu kommt die geprüfte eigene Stellenliste der Smarketer Group: vollständiges
eingebettetes JSON wird gegen die sichtbare Stellenanzahl geprüft; relevante
Detailseiten brauchen passende JobPosting-Daten. Eingebetteter Code wird nicht ausgeführt.
Greenhouse prüft `meta.total`; Änderungsdaten ersetzen keine Veröffentlichungsdaten.
Weitere geprüfte Adapter: Recruitee über den dokumentierten öffentlichen XML-Feed,
Softgarden mit vollständiger ID-Liste und passenden strukturierten Jobdetails,
sowie das offizielle Havas-Media-Stellenwidget (nur gelistete Titel, Standorte und
Bewerbungslinks). Recruitees angekündigte Tokenpflicht für die JSON Careers Site API
betrifft den verwendeten XML-Feed laut Anbieter nicht.
Zusätzlich aktiv: der öffentliche Arbeitnow-API-Feed mit sichtbarer Attribution,
die vollständige öffentliche Vodafone-Jobsuche mit geprüften Detail-/Bewerbungsdaten,
die native Hirschen-Liste und das eigene United-Internet-Portal. Beim Feed stammen
Arbeitgebernamen direkt aus der freigegebenen API; Branchen und Websites werden
nicht erfunden. Der Provider-Zeitstempel ist kein ursprüngliches Veröffentlichungsdatum.

Neu: native geprüfte Listen von Deitron (Ulm), matchandmake (Stuttgart), OMR Jobs,
Burda und pilot sowie die ausdrücklich für Jobbörsen erlaubte Jobicy-API.
Partnerquellen werden individuell gekennzeichnet. Jobicy speichert keine
Feed-Abwesenheit als Ablauf; ältere Jobs werden per Batch-Status abgeglichen.
Unbekannte Status bleiben ausgeblendet und werden täglich erneut geprüft, mit
einem Mindestabstand von einer Stunde zwischen Provider-Durchläufen.

Offene Stellenlisten werden täglich geprüft. Unveränderte HTML-/Vodafone-/Hirschen-
Details werden anhand eines Fingerprints aus den aktuellen Listendaten zwischengespeichert;
neue/geänderte Einträge sofort, unveränderte Details gestaffelt wöchentlich geprüft.
Die private Cache-Datei enthält Fingerprints/Zeitpunkte, keine fremden Volltexte.
Leere Quellen mit `check_empty_daily` werden täglich eingeplant, alle anderen
gestaffelt wöchentlich. Für jede Gruppe gelten 300 Requests und acht Minuten.
Klassifikations-/Parseränderungen verwerfen betroffene Caches. Ein großer kalter
Erstimport kann mehrere gezielte, jeweils begrenzte Läufe benötigen; bei Budgetende
bleibt jeder unvollständige Quell-Snapshot unverändert.

Lever bleibt ohne vollständig freigegebene Quelle zurückgestellt.
SmartRecruiters ist wegen des expliziten Robots-Verbots am API-Host zurückgestellt.
Ashbys `/robots.txt` antwortet 401, seine dokumentierte öffentliche Posting API 200.
Nur für diesen dokumentierten öffentlichen API-Host gilt die Unavailable-Regel aus
RFC 9309 §2.3.1.3; 401 am eigentlichen Job-Endpoint, 429, Serverfehler und explizite
Robots-Verbote werden nicht ignoriert.
Keine automatisierten Indeed-/LinkedIn-Abfragen. Allright/Flightright einmal zählen.
Das auffällige Projecter-Gehalt wird nicht übernommen. Mawaves Trainee-Anzeige
746630 bleibt wegen widersprüchlicher offizieller Statusangaben in Review;
`withheld_job_ids` und der Beleg stehen an der Quelle.

Die Erweiterung umfasst Agenturen, SaaS/FinTech, D2C und digitale Dienste, etwa
Touchpoint, Remazing, deepset, iwoca, Raisin, OMR, SNOCKS, NATURTREU, mammaly
und Bikeleasing. Eine aktiv überwachte Quelle ohne passenden offenen Job zählt
nicht als einstellende Firma. Sperren und ungeklärte Quellen bleiben im Backlog. Die WENKO-Detailquelle bleibt
nach fehlenden strukturierten Stellendaten deaktiviert.

Einzelne unklare ATS-Office-Labels werden nur mit exaktem geprüftem Stellenbeleg
aufgelöst (`location_evidence`), nie durch den allgemeinen Firmensitz. Änderungen
an solchen Belegen und zurückgestellten Job-IDs erzwingen vor einer 304-Bestätigung
eine erneute Verarbeitung der Quelle.

Ausfälle erhalten gute Snapshots. Leere/stark eingebrochene Boards erfordern
eine zweite vollständige Bestätigung. Bloßes Fehlen schließt erst nach zwei
vollständigen erfolgreichen Abrufen; 304 bestätigt nur zuletzt beobachtete IDs.
Nach zehn Tagen unbestätigt: stale, außerhalb aktiver Zählung. Atlas/Suche/Karte
teilen eine Unique-Job-Basis. Remote wird nicht am Firmensitz verortet.

## Skills und Fähigkeiten

Die Suche nutzt denselben schlanken JSON-Index und eine gemeinsame DE/EN-Taxonomie
wie der Import. Belegte Werkzeuge und fachliche Fähigkeiten stehen gruppiert als
Checkboxen mit Trefferzahlen bereit. Mehrere Skills gelten gemeinsam (UND);
Rolle, Ort und die anderen Filter lassen sich damit kombinieren. Suchsynonyme
wie AdWords, Google Analytics 4 oder Lead Generation werden erkannt. Die Auswahl
bleibt in der URL erhalten, übersteht Neuladen und lässt sich einzeln entfernen
oder ganz zurücksetzen. Skills auf Detailseiten verlinken direkt zur Suche.
Titel, Aufgaben und Anforderungen liefern die Belege; Firmenwerbung und Benefits
liefern keine Skills. Kreativrollen benötigen konkrete Performance-/Growth-Aufgaben
mit Werbemitteln oder Kampagnen; reine Design-, Vertriebs- und Content-Rollen
bleiben ausgeschlossen. Versionierte CSS-/JS-Module und ein Snapshot-Parameter
am Suchindex verhindern unpassende alte Browser-Caches nach einem Deployment.

## Cloudflare und Actions

Nur `dist/` wird mit `wrangler.jsonc` veröffentlicht. Worker:
`marketingjob-atlas-de`; echte 404, kein Script, SSR, SPA-Fallback oder
`run_worker_first`. Keine Custom Domain oder zusätzliche Git-Build-Integration.

```sh
npx --no-install wrangler login --device --browser=false --scopes account:read user:read workers_scripts:write
npx --no-install wrangler whoami
SITE_URL=https://marketingjob-atlas-de.DEINE-SUBDOMAIN.workers.dev npm run build
npm test
npm run check:budget
SITE_URL=https://marketingjob-atlas-de.DEINE-SUBDOMAIN.workers.dev npm run deploy
```

Für unbeaufsichtigtes Deployment einen API-Token mit **Account / Workers Scripts /
Edit**, beschränkt auf das Zielkonto, anlegen. Keine DNS-/KV-/Storage-Berechtigung.
Account Read nur bei Bedarf für den gewählten Authentifizierungsweg ergänzen.
Kurzlebige OAuth-Tokens nicht als dauerhaften CI-Token verwenden. Secret interaktiv
setzen, niemals im Chat oder Code eintragen:

```sh
gh secret set CLOUDFLARE_API_TOKEN --repo ThorfinnThor/marketingjobs-germany
gh variable set CLOUDFLARE_ACCOUNT_ID --repo ThorfinnThor/marketingjobs-germany --body DEINE_ACCOUNT_ID
gh variable set SITE_URL --repo ThorfinnThor/marketingjobs-germany --body https://marketingjob-atlas-de.DEINE-SUBDOMAIN.workers.dev
gh workflow run publish.yml --repo ThorfinnThor/marketingjobs-germany -f refresh=true -f source_group=employers
gh run list --repo ThorfinnThor/marketingjobs-germany --workflow publish.yml --limit 3
```

`ci.yml` testet PRs offline ohne Secrets und Deployment. `publish.yml` baut bei
Codeänderungen auf main den vorhandenen Datenstand. Für eine manuelle Aktualisierung
immer eine einzelne Gruppe wählen. Der gesamte Bestand überschreitet das Abrufbudget
eines einzelnen Imports. Die Uhrzeiten der täglichen Läufe gelten in UTC.

| Zeit | source_group | Portale |
|---|---|---|
| 00:17 | corporate | Automobilhersteller, Handel und Industrie, einschließlich der Einzelprüfungen für Bosch |
| 03:17 | platforms | Personio XML bis L außer E, F und G, einschließlich Ziffern |
| 06:17 | platforms-mz | Personio XML von M bis Z außer R und S |
| 09:17 | networks | Personio HTML, Greenhouse, Ashby und Softgarden |
| 12:17 | discovery | Arbeitnow, YubHub, Innovationsregion Ulm, ausgewählte Agenturen und Arbeitgeberlisten |
| 15:17 | employers | Partner, Handel, Industrie und kleinere Arbeitgeberlisten |
| 18:17 | additional | Personio XML für E, F, G, R und S, Recruitee und ausgewählte Direktportale |
| 21:17 | regional | Übrige Direktportale und BITE |

Die Zuordnung steht in `src/ingest/schedule.js`. Die Anfangsbuchstaben beziehen
sich auf die stabile Portalkennung. GitHub kann geplante Läufe verzögert starten.
Bei einem Konflikt mit neueren Änderungen zuerst den aktuellen Stand prüfen
und die betroffene Gruppe gezielt auf dem neuesten main wiederholen.

Ein erfolgreicher Import wird getestet, bei Änderungen versioniert und in derselben
Pipeline veröffentlicht. Nur der Snapshot-Job hat `contents:write`. Die Läufe sind serialisiert.
Überholter main-Stand wird abgewiesen, kein Force-Push. Öffentliche Build-Hashes
verhindern unveränderte Deployments; `force_deploy=true` erlaubt Wiederholung.
Die Live-Prüfung bestätigt Build-Hash und echte 404 mit begrenzten Wiederholungen,
falls die Assets nach dem Upload noch nicht am abgefragten Auslieferungspunkt anliegen.
Keine Keep-alive-Commits oder dauerhaften Build-Artefakte. Fehlende Deploy-Secrets
werden als Fehler gemeldet, während geprüfte Snapshots erhalten bleiben.

## Budget und Wiederherstellung

Import: global 3 / je Host 1 Request, mindestens 1 s Host-Abstand, 15 s Timeout,
maximal 2 Retries mit Retry-After, 300 Requests / 8 Minuten, 8 MiB je Antwort.
Redirects/DNS werden geprüft, die Verbindung verwendet validierte IPs. Partial/
Parserfehler gelten nie als erfolgreich leer. Eigene initiale JS-Dateien maximal
80.000 Bytes gzip, Suchindex ohne Vollbeschreibungen maximal 500.000 Bytes gzip;
sonst blockiert die Budgetprüfung. Aktuelle Messwerte stehen in
`docs/employer-onboarding-2026-12-25-r5-measurements.json`.
Für die Jahresprojektion in Minuten die Importsekunden aller acht Gruppen addieren und mit 365 / 60 multiplizieren.
Installation/CI/Build/Deployment sowie zusätzliche PR-/Code-Läufe separat rechnen.
Lokale Messung ist keine GitHub-Abrechnung; keine Gratis-/Indexierungsgarantie.
Die Kosteneinordnung für tägliche JSON-Updates steht in `docs/costs.md`.

Normalerweise braucht ein Quellenausfall keinen Rollback. Bei Bedarf einen in
`git log -- data/` geprüften Stand auf einem neuen Branch wiederherstellen:

```sh
git switch -c restore-reviewed-snapshot
git restore --source=GEPRUEFTER_COMMIT -- data/jobs.json data/source-state.json data/review.json data/companies.json
npm run validate:data
npm test
npm run build
npm run check:budget
git add data/jobs.json data/source-state.json data/review.json data/companies.json
git commit -m 'Restore reviewed last good snapshot'
git push -u origin restore-reviewed-snapshot
```

Per PR übernehmen. Stale-Daten nicht mit erfundenen Zeitstempeln reaktivieren.
Für vollständigen Code-Rollback nach Prüfung `git revert` verwenden.

## Offene Angaben und Herkunft

Name, Anschrift, Kontakt und gegebenenfalls weitere Betreiberangaben fehlen.
`operator.json` und die öffentlichen Rechtstexte benennen die Lücke. Das bleibt
eine offene Launch-Anforderung; der Nutzer hat den vorgezogenen Live-Stand gewünscht.

Neue Git-Historie; nur lesende Vorlage:
[ThorfinnThor/biojobs-germany](https://github.com/ThorfinnThor/biojobs-germany),
main `aab1e5d82bee2fe7de4e10ce738969786e101339`. Geprüft: AGENTS/HANDOFF,
package/README/public, Importadapter, normalize/taxonomy/geo/search/stats/seo/store
und Tests. Adaptiert: Atlas-Konzept, Renderer-Ansätze, Personio-Feldextraktion,
Standort-Aliase, Unique-Zählung. Keine alten Jobs/Seeds/Domains/Hosting-Configs.

Am 26.10.2026 geprüft:
[Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/),
[HTML-Routing](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/),
[Node-LTS](https://nodejs.org/en/about/previous-releases),
[Ashby-API](https://developers.ashbyhq.com/docs/public-job-posting-api),
[Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html),
[Robots-Standard RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html).
Exakte Dependencies und Lockfile. Lokale Karte:
[Natural Earth](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson),
[Public Domain](https://www.naturalearthdata.com/about/terms-of-use/);
Provenienz zusätzlich in `public/assets/germany.json`.
