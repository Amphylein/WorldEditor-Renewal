# Amphy World Editor — integrierter Build-Kandidat

**Aktueller Einstieg: [MAIN-Integration und gemeinsamer Build](docs/MAIN_INTEGRATION.md).**
Der gemeinsame Entwicklungsbranch ist jetzt `main`. Die folgenden älteren
Anleitungen sind historische Meilensteine, nicht der aktuelle Build-Pfad.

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
- W4 begonnen: Shared-Reader-Bridge, HTML-Wireframe und experimenteller Snapshot-Import in den MFC-Viewport; native Abnahme offen.
- W5–W7: erster integrierter Quellcode-Kandidat: Jolt-DLL, absolute Gebäudeplatzierung, Live-Kollision bei neuen Gebäuden, Map-Compiler und LZO-server_attr. Native Windows-/Runtime-Abnahme offen.
- W8–W13: Roadmap, noch nicht implementiert.
- 8 Preflight- und 12 Projektvorbereitungs-Assertions in isolierter JS-
  Ausführung bestanden. Zusätzlich echte Projekt-/Solution-Texte geprüft:
  alle zwölf benötigten Zielprojekte besitzen Debug|x64 und passende
  Solution-Mappings; alle zwölf Referenz-GUIDs müssen umgebunden werden.
  Release|x64 ist nicht als vollständiger Build abgesichert.
- Zwei Fehler in der ersten Projektgenerator-Entwicklung wurden vor
  Veröffentlichung durch Tests entdeckt und korrigiert: bestehende
  PRTerrainLib-Includes und WE-Debug-Konfigurationen nicht doppelt umschreiben.
- Node-Dateisystem-Staging, MSBuild, GUI, echte Map- und Physiktests stehen aus.

## Neuer integrierter Build und erster Map-Test

**Bitte zuerst [W5_W7_PROGRESS.md](docs/W5_W7_PROGRESS.md) lesen.** Dort stehen der Ein-Befehl-Build, native Smoke-Test, die Jolt-Shortcuts, Asset- und Property-Zuordnung, die Map-Ausgabe sowie alle verbleibenden Einschränkungen. Der vollständige Windows-Build wurde hier noch nicht ausgeführt.

## Lokale Vorbereitung (manueller W2-Preflight)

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

## W4: AMPHYCOL-Kollisionsvorschau

Die separate Vorschau verwendet den gemeinsamen, lokal gebauten
AMPHYCOL-Reader (Dateiformat AMPHYCOL, kein neuer Decoder). Sie ist
unabhängig vom MFC-Build. CMake greift auf deinen autorisierten lokalen
AC_work-Checkout inklusive Jolt-Submodule zu. Kein privater Code wird
in den öffentlichen Editor-Fork kopiert.

~~~powershell
$AC = "C:\DeinPfad\AC_work-editor-test"
cmake -S native -B build-editor-tools -A x64 "-DM2PHYSICS_ROOT=$AC"
cmake --build build-editor-tools --config Release --target AmphyEditorCollisionDump AmphyColTool
$dump = (Get-ChildItem .\build-editor-tools -Recurse -Filter amphy-editor-collision-dump.exe | Select-Object -First 1).FullName
node tools/collision-preview.js $dump "C:\Export\house.amphycol" "C:\Export\house-preview.html"
Start-Process "C:\Export\house-preview.html"
~~~

Der C++-Bridge-Build und diese Befehle wurden noch nicht nativ getestet.
Der bisherige C++-Port des Editors ist ebenfalls nicht vollständig gebaut.
Die HTML-Datei zeigt Kollisionsdrahtgitter, keine GR2-Texturen. Mit der Maus
drehen, Shift+Drag verschieben, Mausrad zoomen. Ground blau, Blocker orange,
kombinierte Rolle grün. Die Datei enthält ausschließlich die gewählte
Kollision; keine Netzwerkverbindung. Maximal 250000 Linien, darüber Fehler.
Die bisherigen MDATR-Dateien können zuerst mit dem vorhandenen
amphycol-converter.exe convert input.mdatr output.amphycol konvertiert
werden. Das ist keine unabhängige MDATR-Vergleichsmessung.

### Experimenteller WorldEditor-Viewport

Wenn der native Editor erfolgreich gebaut ist, kann ein bereits
map-lokal platziertes AMPHYCOL-Szenenfile als Debug-Linien geladen werden:

~~~powershell
node tools/collision-preview.js $dump "C:\Export\map.amphycol" "C:\Export\map.aclines" metin2_map_example flip
~~~

Die letzten beiden Argumente sind der exakte interne Mapname und die
explizite Y-Konvention: same = unveränderte Y-Achse, flip = Y negieren.
Beide sind reine Darstellungsoptionen; anhand einer echten Referenzmap
prüfen, welche korrekt ist. Keine zusätzliche Skalierung, kein
Map-Origin-Offset, kein automatisches Umdeuten von Asset-local in Map-local.
Ein einzelnes Asset am Nullpunkt ist kein vollständiges Map-Szenenfile.

Im Editor die entsprechende Map laden, Viewport fokussieren,
Ctrl+Shift+F9 zum Import, bestehende Object Collision-Anzeige aktivieren.
Ctrl+Shift+F10 entfernt den Snapshot. Neue Map/Reload invalidieren den
Snapshot über eine Generation; ein abweichender Mapname wird abgelehnt.
Nach Objekt-/Terrainbearbeitung Snapshot bewusst neu erzeugen/laden.
Maximal 10000 Linien; kein Clipping/Streaming und keine GPU-Batches
in dieser ersten Anbindung. Die bestehende Kollisionsanzeige bleibt aktiv.
Der Hash in .aclines dient der Herkunftsdokumentation, nicht als
Authentifizierung aktueller Mapdaten. Nicht zum Gameplay oder Export nutzen.

### Tests

~~~powershell
node --test tools/collision-preview.test.js tools/collision-overlay.test.js
cl /nologo /std:c++20 /EHsc /W4 tests\collision-overlay.cpp /Fe:collision-overlay-test.exe
.\collision-overlay-test.exe
~~~

Die 26 JS-Assertions liefen im isolierten V8-Test mit Assertion-Shim.
Der C++-Parser-Test lief tatsächlich unter Linux/GCC 14.2.0 mit
AddressSanitizer und UndefinedBehaviorSanitizer. Native Windows-Bridge,
MFC-Viewport, Kamera/Renderzustand und tatsächliche Assets sind noch offen.
Siehe [W4_PROGRESS.md](docs/W4_PROGRESS.md).

## Weiterentwicklung
- [Roadmap W1–W13](docs/ROADMAP.md)
- [Map-, Kollision- und Attributarchitektur](docs/MAP_AND_PHYSICS.md)
- [Quest-Areas, Exploration, Achievements und MCP](docs/QUEST_AREAS_AND_MCP.md)
- [AGENTS.md](AGENTS.md)

Der Fork enthält eine GPLv3-Lizenzdatei. Die Herkunft und Rechte des
zugrundeliegenden Editors und der beigefügten DLLs müssen unabhängig geprüft
werden. Keine Veröffentlichung kombinierter privater Client-Binaries oder
privater Quellen ohne geklärte Nutzungs-/Lizenzbedingungen.

## Experimental WoW terrain splats (read-only)

The shared DX9 terrain library now accepts the WSB1 bound WSPL sidecar
from wow.export's existing-bundle installer. Native synchronous and
streaming loaders use the same validated alpha planes and existing GPU
upload path. The current editor overlay is patched in place (with backups)
without restaging or modifying physics. Close the editor and debugger.

~~~powershell
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
node --test tools/wow-terrain-splats.test.js
node tools/install-wow-terrain-splats.js "$AC" --check
node tools/install-wow-terrain-splats.js "$AC"
powershell -ExecutionPolicy Bypass -File .\tools\build-staged-editor.ps1 -AC "$AC" -ExeName WorldEditor_WowTerrain_x64.exe -Install -Launch
~~~

Use the exporter tool `metin2-install-terrain-splats.cjs BUNDLE MAP YMIR_ROOT`
first. No new GR2, collision, physics DLL or object exports are required.
The client source version is on a dedicated AC_work feature branch based on
feature/advanced-3d-physics, not main. The installer applies the same
source patch to the user's staged checkout; no separate AC_work branch
switch is needed to test the editor. It refuses incompatible anchors.

The initial version protects imported texture painting/reset and ImGui
palette edits using the map's read-only marker and loaded sidecars. Do not
edit/reorder the TextureSet with external or legacy tools. Ordinary
height/object/physics editing is unchanged. For A/B testing, close the
editor and move wow-splat-bound.bin files and wow-splat-readonly.txt out of
the map (retain a backup), then reopen. The legacy tile.raw is unchanged.
The native loader checks tile bytes, texture order, sector, bounds and
opaque coverage; invalid or missing sidecars use the legacy path. Check
client/editor log for "WoW splat: loaded" or fallback diagnostics.
Existing DX9 alpha filtering/mips and render budgets remain; no exact WoW
height blend, vertex color or layer painting yet.

Portable C++ parser test passed with Linux GCC + ASan/UBSan (exact header
Git blob a334942ed387098c60d4f85fe33e38740739f9c0). Editor patch anchors
were checked against the actual repository source and ImGui handler patch.
Full Windows MFC/DX9 compilation, runtime rendering and client pack testing
are pending; this is a build candidate, not an accepted native release.
