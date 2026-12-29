# KRYTH · Podcast-Studio

**Version 0.5.0 für Windows 11 x64** · [Windows-Installer](https://github.com/kruemmel-python/Anime_Studio/releases/download/v0.5.0/KRYTH-Windows-11-x64.msi) · [Portable ZIP](https://github.com/kruemmel-python/Anime_Studio/releases/download/v0.5.0/KRYTH-Windows-x64-Standalone.zip) · [Alle Downloads und Prüfsummen](https://github.com/kruemmel-python/Anime_Studio/releases/tag/v0.5.0)

KRYTH ist ein lokales 3D-Studio für animierte Podcasts und Musikvideos. Du steuerst eine Figur mit Mikrofon, Webcam oder Tastatur, kombinierst Bewegungen in der Zeitleiste und legst Kamera, Licht und Bühne fest. Für eine Musikproduktion bringst du deine eigene WAV- oder MP3-Datei mit.

## Keine KI-Generierung

**In KRYTH findet keine KI-Generierung statt.** Die Anwendung erzeugt mit generativer KI weder Bilder, Figuren und Videos noch Stimmen, Musik oder Texte. Der Character Creator berechnet Geometrie, Skelett, Kleidung und Haare aus einstellbaren Parametern. Die Animation kombiniert vorgefertigte Bewegungen, Messwerte, Keyframes und physikalische Berechnungen. Das fertige Bild wird in 3D gerendert.

KRYTH nutzt lokal ausgeführte Modelle für **Erkennung und Analyse**. Dazu gehören die Spracherkennung mit Vosk, das Tracking von Gesicht, Körper und Händen mit MediaPipe, die Audioerkennung mit YAMNet und die Trennung von Gesang und Begleitung mit Kim Vocal 2. Die isolierte Gesangsspur steuert die Mimik. Bei der Wiedergabe hörst du den Originalmix. Die automatische Erkennung kann sich etwa bei Chören, Hall oder überlappenden Stimmen irren.

## In fünf Schritten zur ersten Szene

1. Installiere die MSI oder entpacke die portable ZIP vollständig. Starte **KRYTH.exe** und warte auf „Lokal bereit“.
2. Wähle eine Figur oder öffne **Creator**. Passe Körper, Gesicht, Frisur, Kleidung und Zubehör an. Mit **Als neue Figur übernehmen** wechselst du ins Studio.
3. Öffne **Studio wechseln** und wähle eine Bühne. Teste mit **P** die Sprechbewegung oder aktiviere Mikrofon und Webcam.
4. Öffne das **Animationsstudio**. Lade eine WAV oder MP3, warte auf die Analyse und wähle **Song choreografieren**. Bearbeite die Clips und richte unter **Regie & Spuren** die Inszenierung ein.
5. Speichere die Arbeit unter **Projekt** als `.kryth`. Für eine weiterbearbeitbare Figur verwende `.krythchar`, für den Austausch mit anderer 3D-Software `.glb`.

## Neu in 0.5.0

- **Charakterstudio** mit Anime- und Studio-Stil, eigener Geometrie, 52 Gesichtskanälen, Kleidungsvarianten, Accessoires und Windvorschau. Der Testkopf stammt aus dem eigenen Creator.
- **Animationsstudio** mit Schnitt, Kopieren und Einfügen, mehreren Figuren, Regiespuren, Kamerafahrten, Bühnenwechseln und WebM-Export.
- **Neue Bühnen und Auftritte** mit Western-Saloon, Seraph Onyx, Walkürenfels und beweglichen Flügeln. Die Vorlagen enthalten keine Songs.
- **Medaillons** aus eigenen Bildern als 3D-Relief mit GLB- und STL-Export. Die bewegliche Halskette lässt sich pro Figur anpassen.
- **Audioanalyse** mit Zwischenspeicher und **Analyse fortsetzen** nach einem Fehler. Angefangene Abschnitte bleiben bis zum Wechsel der Analyse oder zum Schließen der Sitzung im Arbeitsspeicher erhalten.

![Charakterstudio mit der Anime-Figur Nova](Review/Charakterstudio.jpg)

## Lizenz und Quellcode

KRYTH ist proprietär. **Für die Nutzung des KRYTH-Quellcodes ist vorab die ausdrückliche schriftliche Erlaubnis von Ralf Krümmel erforderlich.** Das gilt auch für private Projekte, Änderungen und eigene Builds. Die offizielle Windows-Version darf im Rahmen der [Lizenz](LICENSE) verwendet werden. Gesetzliche Rechte, GitHub-Plattformrechte und die jeweiligen Lizenzen von Drittkomponenten bleiben unberührt.

[Erlaubnis anfragen](https://github.com/kruemmel-python/Anime_Studio/issues/new) · [Developer ZIP für autorisierte Nutzung](https://github.com/kruemmel-python/Anime_Studio/releases/download/v0.5.0/KRYTH-Developer.zip)

## Installation und vorhandene Projekte


Der MSI-Installer richtet KRYTH für das aktuelle Benutzerkonto unter %LOCALAPPDATA%\Programs\KRYTH ein und erstellt Verknüpfungen auf dem Desktop und im Startmenü. Programm vor Updates schließen. Deinstallation über Windows-Einstellungen → Apps. Lokale Profile und WAV-Cache bleiben im Unterordner resources\app\profile erhalten. Das MSI und die Anwendung sind unsigniert. Die portable Ausgabe lässt sich unabhängig davon entpacken.

## Bühne und Live-Steuerung

Varek, Veyra und Phoenix haben je drei wählbare Bühnenkostüme. Rock, Metal und Pop lassen sich unabhängig davon kombinieren. **V** startet Gesang und **J** Tanz. Die anderen 14 Figuren behalten ihre Kopf- und Gesichtsteuerung.

![Untoter in der Mondgruft](Review/Gruft.png)
![Voodoo-Puppe am Día de Muertos](Review/Ofrenda.png)

Ohne gespeicherte Wahl erscheinen der Untote in der Mondgruft und die Voodoo-Puppe auf der Ofrenda. Die 64 dreidimensionalen Kerzen beider Bühnen flackern individuell. Die Hintergrundbilder bleiben statisch.

Im Kameramenü „Oberkörper, Arme und Hände“ auswählen, beide Schultern sichtbar halten und mit **N** zentrieren. Die Erkennung schätzt Handflächen, Finger und Kinnkontakt. Bei Verdeckungen kann es zu Abweichungen kommen. Choreografien haben Vorrang. Die Erkennung läuft lokal.

Bei Musik die WAV-Analyse „Musik · nur Stimme“ auswählen. Die lokale Trennung steuert die Mimik, der vollständige Mix bleibt hörbar. Das Ergebnis wird für gleiche Inhalte und Modi wiederverwendet. Details und Modellquellen stehen in [WAV-Hinweise.txt](Studio/WAV-Hinweise.txt). Die neue Kameraauswertung nutzt zusätzlich [MediaPipe Pose Lite](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) und [Hand Landmarker](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task).

## Portable Version ohne Python-Installation

1. Im [Release v0.5.0](https://github.com/kruemmel-python/Anime_Studio/releases/tag/v0.5.0) **KRYTH-Windows-x64-Standalone.zip** herunterladen.
2. Das gesamte ZIP in einen kurzen, beschreibbaren Pfad entpacken, etwa D:\Kryth.
3. **KRYTH.exe** im entpackten Ordner starten und auf „Lokal bereit“ warten. Alle Unterordner werden benötigt.

Python, Electron, die Modelle und Sprachbibliotheken sind enthalten. Beim Start sind weder Downloads noch eine eigene Python-Installation erforderlich. Die App ist unsigniert. Persönliche Einstellungen liegen unter resources\app\profile. Beim Aktualisieren in einen neuen Ordner entpacken und den alten Stand aufbewahren.

## Länderstudios

Mit **B** oder **Studio wechseln** die Galerie öffnen, Kulisse und Stil auswählen und **Studio übernehmen** anklicken. Die App merkt sich die Auswahl für jede Figur lokal. Bei „Automatisch“ erhält Varek Science-Fiction, die Weihnachts- und Gruselfiguren Fantasy, Eisbär und Schneetiger Neutral und die übrigen Tiere Modern. „Historisch“ lässt sich ebenfalls manuell wählen. Das Archiv von Lumin-Khar behält seinen eigenen Stil.

![Archiv und acht Länderstudios mit Varek](Review/Studioauswahl.png)

[Galerie ansehen](Review/Studio-Bibliothek.png) · [Optionale Blender-Pipeline](KR-Studios/README.md)

## Selbst bauen (mit Erlaubnis)

Das Repository mit Git LFS klonen und bei Bedarf git lfs pull ausführen. Die automatisch erzeugten GitHub-Quellarchive können für electron.exe einen LFS-Verweis enthalten. Build.cmd erstellt dist\KRYTH und die Standalone-ZIP. Der Build nutzt die eingebaute Python-Laufzeit. Er prüft beide Sprachmodelle mit einem synthetischen Audiosignal. Für einen erneuten Build den bisherigen Ordner dist\KRYTH bei geschlossener App umbenennen. Bei einem abgebrochenen Build ebenfalls zuerst den unvollständigen Ordner umbenennen.

Die eingebettete Laufzeit stammt aus [CPython 3.11.9 für Windows x64](https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip). Die Suchpfade sind über python311._pth auf das Laufzeitverzeichnis begrenzt. Die mitgelieferten Microsoft Visual C++ Laufzeitdateien stammen aus dem x64-Redistributable 14.44.35112. Die Python-Lizenz befindet sich in vendor/runtime/LICENSE.txt.

## Inbetriebnahme und Kalibrierung

- Figur unten links auswählen. P startet die Sprechprobe, L das manuelle Lachen, Esc beendet die Aktion. Varek kann sich bewegen. Die 14 Gäste sind auf Kopf und Gesicht beschränkt.
- M aktiviert das Mikrofon, C die Webcam. Bei aktiver Gesichtserkennung über den Pfeil neben der Webcam die geführte Kalibrierung oder „Sprache und Lachen justieren“ starten. Den angezeigten Satz normal sprechen und danach hörbar lachen. Mit „Profil speichern“ abschließen. Für jede Figur wiederholen.
- Die Messung schätzt den relativen Zeitversatz aus Mundöffnung und Lautstärke. Bei unklarer Messung bleibt die bisherige Korrektur erhalten. „Mundabgleich“ verschiebt die beiden Bewegungsquellen gegeneinander. „Tonkorrektur“ ändert den Versatz in der Aufzeichnung. Die Regler werden direkt für die aktuelle Figur gespeichert. Das Profil enthält numerische Werte, keine Ton- oder Bildaufzeichnungen.
- Für echte Messwerte sind Stimme und Kamera des jeweiligen Nutzers erforderlich. Der mitgelieferte Stand ist ohne persönliche Profile. Der neutrale Kopfbezug wird pro Kamerasitzung ermittelt.
- Aufnahme mit kurzer Probe kontrollieren. Auflösung und Bildrate hängen von Fenster und Hardware ab. Das gespeicherte Format ist WebM mit VP8 und Opus.

## MSI selbst bauen

Nach Build.cmd im Projektordner mit WiX Toolset 4.0.6 auf dem Suchpfad `vendor\runtime\python.exe -I -B build-msi.py` ausführen. Alternativ WIX_EXE auf die wix.exe setzen. Das Ergebnis liegt unter dist. Für den ZIP-Build ist WiX optional. Für eine unveränderte Auslieferung das Programm im Build-Verzeichnis vor dem Paketbau geschlossen lassen.

## Entwicklung (mit Erlaubnis)

Unter Studio liegen Electron-Hauptprozess, IPC-Brücke, Python-Dienst, WebGL-Oberfläche und die lokalen Sprachmodelle. Für den getrennten Entwicklungsstart in Studio mit py -3.11 -m venv env und env\Scripts\python.exe -m pip install -r requirements.txt eine eigene Umgebung erstellen. Alternativ nach Anlegen der Umgebung den Inhalt von vendor\python311 nach Studio\env\Lib\site-packages kopieren. Dann Studio\Start.cmd starten. Der reguläre Build benötigt diese Schritte nicht.

Für die Modultests Node.js 22 mit npm verwenden und in Studio npm test aufrufen. Die Tests verwenden synthetische Eingaben. Studio\node_modules\electron\dist\electron.exe cast-test.cjs startet dort den verborgenen Figurentest. Er erzeugt Testbilder und guest.log. Das erwartete Ende ist „Return Varek Jump true“. Die internen Schalter --test des Hauptprozesses setzen zusätzliche lokale Audio- und Kamerafix­turen voraus, die nicht Teil der Übergabe sind.

package-lock.json und requirements.txt dokumentieren die Paketstände. Der Offline-Satz enthält die benötigten Laufzeitdateien. Ein npm ci ersetzt ihn und setzt Netzzugang voraus. Die Python-Bibliotheken wurden aus den tatsächlich installierten Distributionen isoliert übernommen. Modelle, Abhängigkeiten und Lizenzdateien im jeweiligen Verzeichnis belassen.

Siehe Review/Bewertung.md für den Schätzauftrag und Review/Mimikvergleich.html für die Nahaufnahmen.

