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
- W3–W13: Roadmap, noch nicht implementiert.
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

## Weiterentwicklung
- [Roadmap W1–W13](docs/ROADMAP.md)
- [Map-, Kollision- und Attributarchitektur](docs/MAP_AND_PHYSICS.md)
- [Quest-Areas, Exploration, Achievements und MCP](docs/QUEST_AREAS_AND_MCP.md)
- [AGENTS.md](AGENTS.md)

Der Fork enthält eine GPLv3-Lizenzdatei. Die Herkunft und Rechte des
zugrundeliegenden Editors und der beigefügten DLLs müssen unabhängig geprüft
werden. Keine Veröffentlichung kombinierter privater Client-Binaries oder
privater Quellen ohne geklärte Nutzungs-/Lizenzbedingungen.
