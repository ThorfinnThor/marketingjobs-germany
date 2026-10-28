# ROMA und weitere Arbeitgeber im Ulmer Umfeld

ROMA ist jetzt über die nachgewiesene eigene BITE-Einbindung angebunden.
Die vollständige aktuelle Liste enthält 43 eindeutige Stellen, darunter eine
passende Performance-Marketing-Stelle in Burgau. Falch liefert aus 23 nativen
Stellenkarten zwei breitere Marketingrollen mit tatsächlichem Arbeitsplatz
Merklingen. Burgau und Merklingen werden im gemeinsamen Regionalfilter mit
ihren echten Ortsnamen geführt. Keine Stelle wird in Ulm oder Biberach umbenannt.

| Neue Quelle | Aufgenommene Rollen | Tatsächlicher Arbeitsort |
|---|---|---|
| [ROMA](https://www.roma.de/karriere/stellenangebote) | Senior Performance-Marketing-Manager | Burgau |
| [falch](https://www.falch-careers.com/de/wir-suchen.html) | Marketing Spezialist; Teamleiter Marketing | Merklingen |

## Nachgewiesene Quellen und Identitäten

ROMAs offizielle Seite veröffentlicht `data-bite-jobs-api-listing=roma:main-listing`
und den BITE-Loader. Dessen veröffentlichter Algorithmus ergibt die konkrete
ROMA-Konfiguration; diese verlinkt den öffentlichen v5-SDK mit seiner read-only
POST-Suche. Der öffentlich eingebettete Clientwert wird ausschließlich zur
Laufzeit gelesen und weder in Registry, Snapshot noch Logs gespeichert.

Ungefilterte Suche, vollständige Offset-Pagination, stabile Gesamtzahl und
eindeutige IDs werden geprüft. Alle aktuellen Detail- und Bewerbungslinks
führen auf `karriere.roma.de`. Listen-ID, Root-Hash, Titel, JobPosting-Identifier,
Arbeitgeber, offizieller Listenrücklink und tatsächlicher Arbeitsplatz werden
abgeglichen. Der nachgewiesene Unterschied zwischen Listen-URL mit abschließender
Null und Detail-Canonical ohne diese Null bleibt auf exakt dieselbe Position
beschränkt. Das zuvor ungeklärte `hire.roma.de` wird nicht benötigt oder importiert.
Der geschlossene Vorgänger wird nicht wieder aufgenommen.

Die Performance-Rolle beschreibt eigene Kampagnensteuerung, Google/Meta/Pinterest/
TikTok Ads, Retargeting und Conversion-Optimierung. Der Videograf erhält keine
Performance-Einstufung aus einem allgemeinen Weiterbildungsangebot. Ausschließlich
Aufgaben und Profil fließen in Rollen- und Skillsprüfung ein; die aktuelle
Taxonomie nimmt diese zweite Kreativrolle nicht auf.

Falchs Firmenwebsite verlinkt die Karriere-Liste direkt; der Weiterleitung auf die
www-Domain wurde gefolgt. Die native ungefilterte Liste wird vollständig geprüft.
Sichtbarer Titel, echtes URL-Token, `og:url`, Stellenreferenz und der deutsche
Arbeitsort müssen zusammenpassen. Übersetzungen werden nicht zusätzlich importiert.
Die zwei Mischrollen bleiben im breiteren Marketing; reine Performance-, CRM-
oder SEO-Aufgaben werden nicht aus Unternehmens- oder Vorteilstexten abgeleitet.
Unbekannte Vertragsart und Veröffentlichungsdaten bleiben unbekannt.

robots wurde für die betroffenen Endpunkte geprüft. Die vollständigen verlinkten
[ROMA-Bedingungen](https://www.roma.de/impressum), das
[falch-Karriereimpressum](https://www.falch-careers.com/de/impressum.html) und das
[Firmenimpressum](https://www.falch.com/de/impressum) wurden gelesen.
Originalbeschreibungen, Medien und Layout werden nicht erneut veröffentlicht.
ROMAs Klausel für zum Download angebotene Produkte wird in ihrem Kontext gelesen;
falchs Urheberklausel schützt eigene Texte und Medien. Eine allgemeine Freigabe
oder offene Lizenz wird daraus nicht behauptet. Der Import bleibt auf Fakten,
belegte Skills und eigene kurze Zusammenfassungen begrenzt.

## Offene Quellen und weitere geprüfte Arbeitgeber

| Arbeitgeber | Aktueller Befund |
|---|---|
| Weishaupt, Schwendi | Der konkrete offizielle Suchdienst wurde im ausgelieferten Suchclient gefunden: POST `/services/recruiting/v1/jobs`. robots sperrt ausdrücklich `/services/`; damit bleiben auch der veröffentlichte RSS und dieser Suchdienst gesperrt. SAP-Loader separat gesperrt. Keine Umgehung, kein Nullbestand behauptet. |
| Rehm, Blaubeuren | Offizielle BITE-Kette und echte Filter aus dem veröffentlichten Client geprüft. Vollständige aktuelle Sammlung: sechs eindeutige Stellen, keine Marketing-Titelkandidaten. |
| Axians | Vollständiger offizieller JSON-Feed: 243 eindeutige Stellen, keine Marketing-Titelkandidaten. |
| Kreissparkasse Biberach | Aktuelle Rolle Digitale Medien, echter Arbeitsplatz Biberach an der Riß und Frist 31.10.2026 bestätigt. Die vollständigen Hinweise beschränken Informationen/Daten ausdrücklich auf persönlichen Gebrauch und Links auf Zustimmung. Daher keine Aktivierung und kein ATS-Umweg. |
| p-Beauty, Biberach | Passender Content/CRO-Hinweis, aber widersprüchliche aktuelle Listenmitgliedschaft; nicht gezählt. |
| Fahrradprofis, Ravensburg | Konkreter breiterer Kandidat; nicht als Ulm- oder Biberach-Arbeitsplatz gezählt. Weitere technische Quellenprüfung offen. |
| Wenzel, Buch bei Illertissen | Weitere konkrete Social-/Marketingrolle; vollständige Bedingungen und technische Abnahme noch offen. |
| Scheppach, Rayher, Linzmeier, Noerpel | Geprüfte Listen ohne zusätzliche bestätigte passende Marketingstelle. |
| Bantleon, robatherm, Nilfisk | Weitere Quellenprüfung offen. |

17 Arbeitgeberbefunde dieser Runde sind privat dokumentiert. Die regionale
Arbeitgeberbasis ist nicht ausgeschöpft. Ein Nullbestand oder eine gesperrte Quelle
ist kein Beleg dafür, dass es im Umfeld keine weiteren Arbeitgeber gibt.

## Betrieb und Prüfung

Tägliche Aktualisierung um 03:17 UTC bleibt bestehen. Vollständige Listen werden
geprüft; Details verwenden den vorhandenen gestaffelten Cache. Dubletten,
ausdrückliche Fristen, wiederholtes vollständiges Fehlen und die Zehntages-Frist
bleiben wirksam. Teilfehler behalten den letzten bestätigten Snapshot. Limits
bleiben 300 Requests und acht Minuten pro Import.

Nach Zusammenführung mit dem zwischenzeitlichen Tages-Snapshot mussten weitere
Details mit der neuen Skills-Verarbeitung geprüft werden. Der erste vollständige
Lauf erreichte sein 300-Anfragen-Limit; 44 Quellen behielten ihren letzten
bestätigten Stand. Ein gezielter begrenzter Nachlauf bestätigte alle 44 Quellen
mit 202 Anfragen in 86.760ms. Anschließend wurde der Gesamtlauf erneut gestartet.
Offene Quellen mit älterem erfolgreichem Prüfstand erhalten jetzt Vorrang vor
bereits frischer geprüften Quellen. Ein Integrationstest prüft, dass nach einem
erreichten Limit beim nächsten Lauf tatsächlich andere ältere Quellen drankommen.

Es bleibt bei JSON und statischen Dateien ohne zusätzliche Datenbank oder
kostenpflichtigen Feed. Private Recherche, Review und Quellenzustand werden nicht
veröffentlicht. Offline-Tests prüfen neue Identitäten, vollständige Pagination,
Fehlerfälle, deutsche Arbeitsorte und den Ausschluss von Vorteilstexten aus Skills.
Veröffentlichte Messwerte werden nach dem finalen Live-Abgleich ergänzt.

## Veröffentlicht und live geprüft

661 eindeutige aktive Stellen bei 289 Arbeitgebern; davon 350
Performance/Growth und verwandte Rollen. 77 im gemeinsamen Regionalfilter
(38 spezialisiert), darunter 2 tatsächlich Merklingen und 1 Burgau.
Das Ziel von 1.000 ist weiterhin nicht erreicht.

179 Offline-Tests und 56 abschließende Live-Prüfungen bestanden.
[Vollständiger Refresh und Deploy](https://github.com/ThorfinnThor/marketingjobs-germany/actions/runs/40670648041): 300 Requests,
127864ms, 134/135 versuchte Quellen erfolgreich, 1 Fehler.
Der abschließende Vodafone-Nachlauf bestätigte die eine noch zurückgestellte
Quelle mit12Anfragen in33273ms. Aktueller Zustand:0 fehlgeschlagene aktivierte Quellen.
Cloudflare-Version: 6567ac51-af65-4505-b14a-e48408e39919. Öffentlicher Build-Hash:
`970f6296a8e2a528ef68ba1a1726dcca35f8b2edf64daf555d1b55a7112013e4`.

Der reguläre tägliche Lauf war am 28.10. ebenfalls erfolgreich. Sein Snapshot
802dd06 wurde vor Veröffentlichung mit den neueren lokalen Quellenständen
zusammengeführt. Die drei neuen direkten Arbeitgeberstellen bleiben bestätigt;
der Gesamtbestand berücksichtigt zusätzlich aktuelle Änderungen der bestehenden
Feeds und Ablauf-/Dublettenregeln.
