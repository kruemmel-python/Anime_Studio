## Ergänzung zum Stand 0.4.0

Die folgende ursprüngliche Schätzgrundlage dokumentiert einen früheren Stand. Für eine aktuelle Bewertung zusätzlich die drei Bühnenfiguren mit Kostümen, Gesang und Tanz, die Haar- und Stoffbewegungen, elf Studios einschließlich animierter Kerzen, Hand- und Körpertracking, WAV-Stimmentrennung mit Cache sowie das Windows-MSI separat berücksichtigen. Funktionsumfang und Einschränkungen stehen in der README.

# Auftrag zur technischen Aufwandsschätzung

Gesucht sind die heutigen Kosten, um den vorliegenden Funktionsumfang für Windows x64 erneut zu entwickeln. Bitte den Aufwand nach Rollen, Personentagen, Tagessätzen, Fremdkosten und Unsicherheit aufschlüsseln. Den funktionierenden Stand anhand der beiliegenden Quellen und der laufenden Anwendung prüfen. Keine historischen Arbeitsstunden oder Verkaufspreise aus Dateigrößen ableiten.

## Zwei vergleichbare Szenarien

1. Vorhandene einsatzbereite Modelle, vorhandene Szene und zugelieferte freie bzw. lizenzierte Bibliotheken als Ausgangspunkt. Aufwand für Programmierung, Integration, Tests und Übergabe schätzen.
2. Zusätzlich die Aufbereitung der vom Auftraggeber gelieferten Ausgangsfiguren, Rigging, individuelle Mimik, Bewegungssteuerung und Animation kalkulieren. Den optionalen Neuentwurf der ursprünglichen 3D-Modelle getrennt ausweisen. Die GLB-Dateien sind laut Auftraggeber eigene Assets.

## Prüfbare Arbeitspakete

| Bereich | Umfang | Einstieg |
|---|---|---|
| Desktop | Fenster, lokale Prozesse, IPC, Geräte, Status und Bedienung | Studio/main.cjs, bridge.cjs, web/index.html, style.css |
| 3D-Studio | Szene, Licht, Kameras, Figurenwechsel, Aktionen, Bewegungen, Kopf-Hals-Kopplung | web/app.js, neck.js, cast.js |
| Gesichter | 14 Gäste mit je 22 Knochen, Mundhöhle, Zahnreihen, Zunge, Lidsteuerung und separaten Parametern | characters/Articulated, web/oral.json, KR/kr_blender |
| Sprachdienst | Deutsche Transkription, lokale Sprach- und Lacherkennung, Mikrofon und WAV, Pegel und Lautformen | Studio/voice.py, web/sound.js, sampler.js |
| Tracking | Webcam, Worker, Orientierung, Blick, Blinzeln, Zwinkern, Augenreferenzen und Kalibrierung | web/camera.js, face-worker.js, calibration.js, eyelids.js, blink.mjs |
| Synchronisation | Signalabgleich, profilabhängige Regler und Zeitkorrektur, getrenntes manuelles und automatisches Lachen | web/synchrony.mjs, sound.js, camera.js, app.js |
| Aufzeichnung | Canvas, Audio, Zeitstempel, WebM-Export und Speicherdialog | web/sound.js, Studio/main.cjs |
| Qualität | Automatisierte Tests, Sichtprüfung, Modellberichte, Windows-Build und Dokumentation | Studio/*test.mjs, cast-test.cjs, build.py, Review |

Die Unterpfade web beziehen sich auf Studio/web. Die GLB-Laufzeitdateien genügen für den Build. Die editierbaren Blender-Dateien und die projektbezogenen Rigging-Skripte dienen der fachlichen Prüfung. Die Skripte setzen die separate KR-Blender-Studio-Umgebung voraus. Deren allgemeine Engine und Installation sind kein Bestandteil der App.

## Zukauf und Abgrenzung

Electron, Three.js, MediaPipe Face Landmarker, Vosk mit deutschem Modell, YAMNet über LiteRT, webm-muxer, Lucide und die Schriften Inter und Space Grotesk sind Fremdkomponenten. Integration und Anpassung kalkulieren. Es fand kein eigenes Training dieser Modelle statt. Vor Weitervertrieb Lizenzunterlagen und Rechte an allen Fremdkomponenten separat prüfen.

## Abnahme und verbleibende Risiken

- Alle 15 Figuren wechseln, Nahaufnahme und Profil vergleichen. Bei Gästen müssen Bewegungsbefehle gesperrt bleiben. Beim Zombie besonders den erhobenen Arm bei starker Kopfneigung prüfen.
- Zwei deutlich verschiedene Profile speichern, App neu starten, Werte je Figur kontrollieren, eines zurücksetzen. Mit echter Webcam und Stimme leise und laute Sätze sowie Lachen aufnehmen und Bild-Ton-Versatz beurteilen.
- Die automatische Zeitmessung schätzt den Zusammenhang zwischen Pegel und Mundbewegung. Pausen, Störschall, Gerätewechsel und Modelllatenzen beeinflussen sie. Die Lautformen sind heuristisch. Lacherkennung und Lippenbewegung können abweichen. Synthetische Tests ersetzen keine Abnahme mit der Zielhardware.
- Elf Gastmodelle überschreiten 150.000 Dreiecke. Profilansichten können Übergänge an Lippen und Lidern zeigen. Bildrate, Arbeitsspeicher, lange Aufnahmen und unterschiedliche Kameras separat testen.
- Optionalen Aufwand für signierten Installer, Updates, weitere Betriebssysteme, Lizenzprüfung, Hardwarematrix, Langzeittests und produktionsreife Optimierungen separat anbieten.

Bitte pro Position ein Minimum, einen realistischen Wert und ein Maximum angeben, Annahmen offenlegen und gemeinsame Aufwände nur einmal zählen. Die beigefügte CSV kann als Kalkulationsvorlage dienen.

