# Länderstudios mit KR Blender Studio 1.3.0

Alle fertigen Studio-Dateien liegen in Studio/web/studios. Zum Spielen, Aufnehmen und Bauen der Standalone-Version ist Blender nicht erforderlich.

Zur optionalen Neubearbeitung die Umgebungsvariable KR_BLENDER_STUDIO auf den lokalen Installationsordner mit runtime.json setzen. Der Standard ist H:\KR-Blender-Studio. Folgende Befehle im Projektstamm in PowerShell ausführen.

    python KR-Studios/prepare.py
    python Studio/build-studios.py
    python Studio/build-interiors.py japan
    Set-Location Studio
    .\node_modules\electron\dist\electron.exe room-preview.cjs
    .\node_modules\electron\dist\electron.exe rooms-test.cjs

prepare.py erzeugt die lokalen Laufzeitdateien aus der Installation und registriert finish_country nur in der Kopie. build-studios.py erzeugt fehlende Länder- und Stilvarianten. build-interiors.py erzeugt ohne Parameter fehlende Innenräume. Mit Ländernamen wie japan oder germany baut es die jeweilige Architektur neu. Vor einem erneuten Export vorhandene Änderungen sichern. room-preview.cjs rendert Wandtexturen, Vorschaubilder und die Übersicht neu. Nach Abschluss der Vorschau prüft rooms-test.cjs die Galerie und den Profilwechsel in einer eigenen Testumgebung. Das Ergebnis steht in Studio/studio-check.log.

Die 40 Szenenvarianten teilen sich acht detaillierte Architekturmodelle. Die fünf Stilrichtungen ändern Materialwirkung, Farben und Beleuchtung. Für jede Figur werden Land und Stil lokal gespeichert.
