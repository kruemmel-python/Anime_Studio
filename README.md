# KRYTH · Podcast-Studio | Developer-Kit

## Start unter Windows x64

1. ZIP vollständig in einen kurzen, beschreibbaren Pfad entpacken, etwa D:\Kryth. Das Programm legt dort den Build und beim Start lokale Daten an.
2. Python 3.11 x64 mit Windows-Python-Launcher installieren, falls noch nicht vorhanden. Mit py -3.11 -V prüfen. Diese Python-Version bleibt auch zum Betrieb erforderlich.
3. Build.cmd doppelklicken. Das Skript baut dist\KRYTH, kompiliert den Python-Sprachdienst zu Bytecode und prüft das Laden der Sprachmodelle. Alternativ im Projektordner py -3.11 build.py ausführen. Die vielen kleinen Dateien brauchen insbesondere auf Netzlaufwerken Zeit.
4. Über Start.cmd oder dist\KRYTH\KRYTH.exe starten. Der gesamte Ordner dist\KRYTH gehört zusammen. Die Browseroberfläche und die Anwendung laufen mit der enthaltenen Electron-Laufzeit. JavaScript wird von Electron ausgeführt. Es gibt keinen signierten Installer.
5. Für einen neuen Build zuerst die App schließen und den bisherigen Ordner dist\KRYTH umbenennen. Bei einem abgebrochenen Build ebenfalls zuerst umbenennen. Lokale Einstellungen liegen im jeweiligen Build unter resources\app\profile. Auf einem anderen PC neu bauen, da die virtuelle Umgebung auf die lokale Python-Installation verweist.

Das Build-Skript nutzt die mitgelieferten Windows-x64-Bibliotheken. Kein pip, npm, Blender, Konto oder externer Dienst ist für diesen Build vorgesehen. Bei fehlenden nativen DLLs die Installation der Visual-C++-Laufzeit x64 und der Python-Installation prüfen. Die ZIP enthält ausführbare Abhängigkeiten und soll wie Quellcode vor dem Start geprüft werden.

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

