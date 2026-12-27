# KRYTH · Podcast-Studio

## Windows x64 ohne Python-Installation

1. Im [Release v0.3.0](https://github.com/kruemmel-python/Anime_Studio/releases/tag/v0.3.0) **KRYTH-Windows-x64-Standalone.zip** herunterladen.
2. Das gesamte ZIP in einen kurzen, beschreibbaren Pfad entpacken, etwa D:\Kryth.
3. **KRYTH.exe** im entpackten Ordner starten und auf „Lokal bereit“ warten. Alle Unterordner werden benötigt.

Python, Electron, die Modelle und Sprachbibliotheken sind enthalten. Beim Start sind weder Downloads noch eine eigene Python-Installation erforderlich. Die App ist unsigniert. Persönliche Einstellungen liegen unter resources\app\profile. Beim Aktualisieren in einen neuen Ordner entpacken und den alten Stand aufbewahren.

## Länderstudios

Mit **B** oder **Studio wechseln** die Galerie öffnen, Kulisse und Stil auswählen und **Studio übernehmen** anklicken. Die App merkt sich die Auswahl für jede Figur lokal. Bei „Automatisch“ erhält Varek Science-Fiction, die Weihnachts- und Gruselfiguren Fantasy, Eisbär und Schneetiger Neutral und die übrigen Tiere Modern. „Historisch“ lässt sich ebenfalls manuell wählen. Das Archiv von Lumin-Khar behält seinen eigenen Stil.

![Archiv und acht Länderstudios mit Varek](Review/Studioauswahl.png)

[Galerie ansehen](Review/Studio-Bibliothek.png) · [Optionale Blender-Pipeline](KR-Studios/README.md)

## Selbst bauen

Das Repository mit Git LFS klonen und bei Bedarf git lfs pull ausführen. Die automatisch erzeugten GitHub-Quellarchive können für electron.exe einen LFS-Verweis enthalten. Build.cmd erstellt dist\KRYTH und die Standalone-ZIP. Der Build nutzt die eingebaute Python-Laufzeit. Er prüft beide Sprachmodelle mit einem synthetischen Audiosignal. Für einen erneuten Build den bisherigen Ordner dist\KRYTH bei geschlossener App umbenennen. Bei einem abgebrochenen Build ebenfalls zuerst den unvollständigen Ordner umbenennen.

Die eingebettete Laufzeit stammt aus [CPython 3.11.9 für Windows x64](https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip). Die Suchpfade sind über python311._pth auf das Laufzeitverzeichnis begrenzt. Die mitgelieferten Microsoft Visual C++ Laufzeitdateien stammen aus dem x64-Redistributable 14.44.35112. Die Python-Lizenz befindet sich in vendor/runtime/LICENSE.txt.

## Inbetriebnahme und Kalibrierung

- Figur unten links auswählen. P startet die Sprechprobe, L das manuelle Lachen, Esc beendet die Aktion. Varek kann sich bewegen. Die 14 Gäste sind auf Kopf und Gesicht beschränkt.
- M aktiviert das Mikrofon, C die Webcam. Bei aktiver Gesichtserkennung über den Pfeil neben der Webcam die geführte Kalibrierung oder „Sprache und Lachen justieren“ starten. Den angezeigten Satz normal sprechen und danach hörbar lachen. Mit „Profil speichern“ abschließen. Für jede Figur wiederholen.
- Die Messung schätzt den relativen Zeitversatz aus Mundöffnung und Lautstärke. Bei unklarer Messung bleibt die bisherige Korrektur erhalten. „Mundabgleich“ verschiebt die beiden Bewegungsquellen gegeneinander. „Tonkorrektur“ ändert den Versatz in der Aufzeichnung. Die Regler werden direkt für die aktuelle Figur gespeichert. Das Profil enthält numerische Werte, keine Ton- oder Bildaufzeichnungen.
- Für echte Messwerte sind Stimme und Kamera des jeweiligen Nutzers erforderlich. Der mitgelieferte Stand ist ohne persönliche Profile. Der neutrale Kopfbezug wird pro Kamerasitzung ermittelt.
- Aufnahme mit kurzer Probe kontrollieren. Auflösung und Bildrate hängen von Fenster und Hardware ab. Das gespeicherte Format ist WebM mit VP8 und Opus.

## Entwicklung

Unter Studio liegen Electron-Hauptprozess, IPC-Brücke, Python-Dienst, WebGL-Oberfläche und die lokalen Sprachmodelle. Für den getrennten Entwicklungsstart in Studio mit py -3.11 -m venv env und env\Scripts\python.exe -m pip install -r requirements.txt eine eigene Umgebung erstellen. Alternativ nach Anlegen der Umgebung den Inhalt von vendor\python311 nach Studio\env\Lib\site-packages kopieren. Dann Studio\Start.cmd starten. Der reguläre Build benötigt diese Schritte nicht.

Für die Modultests Node.js 22 mit npm verwenden und in Studio npm test aufrufen. Die Tests verwenden synthetische Eingaben. Studio\node_modules\electron\dist\electron.exe cast-test.cjs startet dort den verborgenen Figurentest. Er erzeugt Testbilder und guest.log. Das erwartete Ende ist „Return Varek Jump true“. Die internen Schalter --test des Hauptprozesses setzen zusätzliche lokale Audio- und Kamerafix­turen voraus, die nicht Teil der Übergabe sind.

package-lock.json und requirements.txt dokumentieren die Paketstände. Der Offline-Satz enthält die benötigten Laufzeitdateien. Ein npm ci ersetzt ihn und setzt Netzzugang voraus. Die Python-Bibliotheken wurden aus den tatsächlich installierten Distributionen isoliert übernommen. Modelle, Abhängigkeiten und Lizenzdateien im jeweiligen Verzeichnis belassen.

Siehe Review/Bewertung.md für den Schätzauftrag und Review/Mimikvergleich.html für die Nahaufnahmen.

