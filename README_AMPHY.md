# Amphy World Editor — erster Portierungsstand

Basis: Kaptan Yosun's WorldEditor Renewal. Der Upstream-README nennt Mainline,
DirectX 9, Granny 2.11.8 und DevIL 1.8 static. Das Repository enthält Map-,
Objekt-, Effekt- und Animationseditor, aber nicht die vollständigen Client-
Bibliotheken. Wir erhalten den bestehenden Editor und erweitern ihn schrittweise.

## Entwicklungsstand

- W1: Quellcode-/Buildaudit, read-only Preflight und erste lokale
  Projektvorbereitung vorhanden.
- W2: Debug x64 Projektkandidat (NICHT kompiliert). Weitere API/ABI-,
  Renderer- und Linker-Anpassungen sind offen.
- W3 begonnen: abgesicherter Legacy-Attributcodec und gestagter M2CD-Export; erste x64-Linkernamen angepasst. Der Editor selbst ist noch nicht nativ gebaut.
- W4–W13: Roadmap, noch nicht implementiert.
- 8 Preflight- und 12 Projektvorbereitungs-Assertions in isolierter JS-
  Ausführung bestanden. Zusätzlich echte Projekt-/Solution-Texte geprüft:
  alle zwölf benötigten Zielprojekte besitzen Debug|x64 und passende
  Solution-Mappings; alle zwölf Referenz-GUIDs müssen umgebunden werden.
  Release|x64 ist nicht als vollständiger Build abgesichert.
- Zwei Fehler in der ersten Projektgenerator-Entwicklung wurden vor
  Veröffentlichung durch Tests entdeckt und korrigiert: bestehende
  PRTerrainLib-Includes und WE-Debug-Konfigurationen nicht doppelt umschreiben.
- Node-Dateisystem-Staging, MSBuild, GUI, echte Map- und Physiktests stehen aus.

## Lokale Vorbereitung (optional, für den ersten Entwickler-Build)

Voraussetzungen: Git, Node.js (24 empfohlen), Visual Studio mit C++ Desktop,
MFC x64, Windows SDK und passendem v145 Toolset, lokale berechtigte x64
Client-Abhängigkeiten. Keine mitgelieferten Win32-DLLs blind verwenden.
Insbesondere Granny, Miles, DevIL und Python auf ABI und Lizenz prüfen.
Die originale D:-Assetstruktur wird erst später durch ein konfigurierbares
Workspace-Konzept ersetzt.

~~~powershell
git clone --branch feature/amphy-world-editor https://github.com/Amphylein/WorldEditor-Renewal.git
cd WorldEditor-Renewal
node --test tools/preflight.test.js tools/prepare.test.js
$AC = "C:\DeinPfad\AC_work-editor-test"
node tools/preflight.js $AC
node tools/prepare-x64.js $AC
~~~

Verwende einen separaten lokalen Checkout/Kopie des funktionsfähigen
x64-Clients, NICHT Codex' laufenden Arbeitsbaum. Extern-Abhängigkeiten müssen
dort bereits lokal vorhanden sein. Die Befehle oben sind read-only.
Das Preflight-JSON prüft Projektpfade, Konfigurationen und Solution-Mapping.
readyForNativeBuild bleibt bewusst false: es kann keine ABI-/Buildgarantie geben.

Wenn die zwölf Referenzen brauchbar sind, kann die lokale Editor-Kopie
explizit erzeugt werden:
~~~powershell
node tools/prepare-x64.js $AC --stage
~~~
Das Werkzeug kopiert nur ClientSource/WorldEditor in den NEUEN WorldEditor-
Ordner des separaten Client-Checkouts. Es verweigert vorhandene Ziele.
Es ändert Projektpfade/GUIDs anhand der lokalen Solution, Debug x64,
C++20, x64-Include/Lib-Pfade, TargetMachine und TerrainLib-Includes.
Die bestehende Solution, andere Clientprojekte und der Originalfork
werden nicht verändert. Keine SDKs/DLLs werden kopiert. Die alten
Konfigurationen im Overlay nicht benutzen. Kein Build oder Start erfolgt.

In der passenden VS Developer PowerShell (Kandidat, nicht verifiziert):
~~~powershell
$Client = Join-Path $AC "metin2_client\Srcs\Client"
msbuild (Join-Path $Client "WorldEditor\WorldEditor.vcxproj") /m /p:Configuration=Debug /p:Platform=x64 "/p:SolutionDir=$Client\" /bl:WorldEditor-build.binlog
~~~
Erwartetes Ausgabeverzeichnis: Client/bin/WorldEditor/x64/Debug, abhängig
von tatsächlichen Projekt-/MSBuild-Einstellungen. Kein EXE-Start bevor
Architektur, DLLs, Assetpfade und Testdaten geklärt sind. Fehlerprotokoll
lokal sichern; private Quelltexte und Binlogs nicht öffentlich hochladen.
Der Projektkandidat ist eine Ausgangsbasis, nicht ein fertiger Port.
EterBase/Filename.h aus dem Fork wird ausdrücklich nicht über die Client-
Version kopiert. Unterschiede getrennt prüfen.

## W3: Legacy-Dateisicherheit und Tests

Neue Dateien: DataCtrl/LegacyAttrCodec.h und SafeFileOutput.h. Die
attr.atr-Header/Payload-Semantik bleibt unverändert. Beim neuen Terrain
wird ein bestehendes attr.atr bewusst nicht überschrieben; normale Saves
ersetzen erst nach erfolgreichem Schreiben und Flush/Close. Der Reset
liest und validiert die vollständige bestehende Datei auf Disk, löscht
wie vorher nur das obere Nibble, propagiert Fehler. Das betrifft nicht
server_attr. Es ist eine Absicherung pro Datei, keine atomare
Transaktion über die vollständige Map. Reset mehrerer Sektoren kann bei
späterem Fehler bereits frühere Sektoren geändert haben.

M2CD: temporäre Ausgabe, Fehler aus Sektoren werden propagiert, keine
Publikation bei unvollständigem Write. Kollisionsrecords werden vor
Freigabe der temporären Besitzer kopiert. Deklarierte fehlende oder
malforme Objektzeilen werden abgelehnt; Dezimalwerte für Rotation und
HeightBias werden nicht abgeschnitten. Legacy M2CD bleibt auf die
verifizierten alten Sphere/Plane/Cylinder-Records beschränkt; andere
Instanztypen führen zum Fehler, nicht zu einem defekten Count. Fehlende
Properties/MDATR können weiterhin gemäß altem Code übersprungen werden.
M2CD ist noch nicht als vollständig oder serverkompatibel abgenommen.
Der alte fehlerhafte Debug-Readback wurde entfernt; ein unabhängiger
Format-/Semantikvergleich bleibt offen.

Portable C++-Fixture wurde tatsächlich ausgeführt (GCC 14.2.0, Linux,
C++20, -Wall -Wextra -Werror -pedantic, ASan/UBSan). Die getesteten
Header- und Testdateien wurden per Git-Blob-SHA mit dem gepushten Stand
abgeglichen. Windows/MFC/Win32-Dateisicherung und echter M2CD-Export sind
noch nicht ausgeführt.

Windows Developer PowerShell, getrennt vom Editor:
~~~powershell
cl /nologo /std:c++20 /EHsc /W4 tests\legacy-attr-codec.cpp /Fe:legacy-attr-test.exe
.\legacy-attr-test.exe
~~~

Die Linkernamen für Granny 2.11.8, Miles, SpeedTree und CryptoPP
wurden im x64-Zweig an den lokalen Client-Bibliotheksaufbau angepasst.
Ob die lokal installierten x64-Bibliotheken einschließlich ILU/Python
tatsächlich passen, muss der native Build beweisen.

## Weiterentwicklung
- [Roadmap W1–W13](docs/ROADMAP.md)
- [Map-, Kollision- und Attributarchitektur](docs/MAP_AND_PHYSICS.md)
- [Quest-Areas, Exploration, Achievements und MCP](docs/QUEST_AREAS_AND_MCP.md)
- [AGENTS.md](AGENTS.md)

Der Fork enthält eine GPLv3-Lizenzdatei. Die Herkunft und Rechte des
zugrundeliegenden Editors und der beigefügten DLLs müssen unabhängig geprüft
werden. Keine Veröffentlichung kombinierter privater Client-Binaries oder
privater Quellen ohne geklärte Nutzungs-/Lizenzbedingungen.
