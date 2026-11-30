# SpeedTree — Sofortfix und SDK-4.1-Upgrade (lokale DEV)

Stand 2026-11-30. Das ist eine lokale Testanleitung, kein bereits getesteter
SDK-Wechsel. Der Editor wurde unter Windows x64 gebaut und startet. Die Wüstenmap
stürzt im SpeedTree-Compute ab. 87 SPT getestet: 84 OK, 3 Cinnamonfern failfast.
Das isolierte Testprogramm belegt, dass der Editor nicht erforderlich ist, um
den Fehler auszulösen. /MTd und _ITERATOR_DEBUG_LEVEL=2 passen zur vorhandenen LIB.

## A. Sofort weiterarbeiten (keine SDK-Änderung)

Nur den vorhandenen Testcheckout benutzen, nicht die produktive SRC.
WorldEditor und Debugger beenden. Im x64 Developer PowerShell:

```powershell
cd "$env:USERPROFILE\Desktop\WorldEditor-Renewal"
$AC = "$env:USERPROFILE\Desktop\AC_work-editor-test"
git fetch origin feature/amphy-world-editor
git show FETCH_HEAD:tools/apply-speedtree-guard.ps1 |
    Set-Content -Encoding ASCII "$env:TEMP\apply-speedtree-guard.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\apply-speedtree-guard.ps1" -AC $AC
powershell -ExecutionPolicy Bypass -File .\tools\build-editor.ps1 -AC $AC -ReuseStagedEditor
```

Absichtlich fetch/git show statt pull/reset: frühere lokale Buildkorrekturen
und die gestagte WorldEditor-SRC nicht überschreiben. Das Skript prüft Anker,
sichert beide Dateien als .amphy-spt-v1.bak und patcht SpeedTreeForest.cpp
(GetMainTree, bekannte drei Dateinamen vor Compute sperren) und GameLib/Area.cpp
(keine TREE-Instanz mit Nullpointer markieren). Es ist kein allgemeiner
Crash-Handler und wurde noch nicht nativ getestet. Direkte Vorschau-Aufrufe
außerhalb des Forest-Pfads sind nicht abgedeckt. Fehlende Tree-Instanzen bleiben
unrenderbar; Legacy-Kollisionsexporte können kontrolliert abbrechen. Keine
Kollisionsergebnisse erfinden. Speichern zunächst nur auf einer Map-Kopie.
Der bestehende __SaveObjects schreibt ObjectData/CRC/XYZ unabhängig von
renderbaren Instanzen; tatsächlichen Roundtrip noch testen.

Nach erfolgreichem Build:

```powershell
$Bin = Join-Path $AC 'metin2_client\Srcs\Client\bin\WorldEditor\x64\Debug'
Copy-Item "$Bin\WorldEditor_Debug_x64.exe" 'D:\ymir work\' -Force
Get-ChildItem "$Bin\*.pdb" | Copy-Item -Destination 'D:\ymir work\' -Force
Start-Process -FilePath 'D:\ymir work\WorldEditor_Debug_x64.exe' -WorkingDirectory 'D:\'
```

Wüstenmap laden, Warnungen überprüfen, weitere Map testen, Save/Reopen auf
Kopie und AreaData-Einträge (CRC/XYZ/Rotation/HeightBias) vergleichen. Keine
originalen SPT umbenennen oder löschen. Rückgängig: beide .amphy-spt-v1.bak
zu ihren ursprünglichen Dateinamen zurückkopieren und neu bauen. Lokale
andere Änderungen zwischen Backup und Restore vorher abgleichen.

## B. Separaten SpeedTree-4.1-Testcheckout vorbereiten

Quellkandidat (öffentlich auffindbar, nicht als Open Source bestätigt):
https://github.com/RetiredSDK/speedtree/tree/speedtree_4_1_bs2022
Geprüfter Commit: 7a54accfdb0b968273ec90e4f959f12e35350909.
Eine zweite Referenz https://git.old-metin2.com/libraries/speedtree
beschreibt im Suchindex exakt den Cinnamonfern-NaN-Absturz; eigentlicher
Patch nicht gelesen. Keine SDK-Quellen/Binaries in unsere Repos kopieren,
Herkunft und Nutzungsrechte prüfen, lokal getrennt halten.

```powershell
cd "$env:USERPROFILE\Desktop"
git clone --branch speedtree_4_1_bs2022 --single-branch https://github.com/RetiredSDK/speedtree.git SpeedTree41-dev
cd .\SpeedTree41-dev
git checkout --detach 7a54accfdb0b968273ec90e4f959f12e35350909
git switch -c amphy-x64-dev
Start-Process '.\Source\SpeedTreeRT_VC14.sln'
```

**Nicht einfach /p:Platform=x64 aufrufen:** geprüftes StaticLib-Projekt
Source/RT_StaticLib/SpeedTreeRT_StaticLib_VC14.vcxproj enthält nur Win32.
In Visual Studio Konfigurationsmanager: Debug (Full) und Release (Full),
jeweils neue x64-Plattform aus Win32 kopieren; nur StaticLib bauen.
Z-up beibehalten, Toolset v145 (oder v143 falls installiert; gleiche CRT/
STL ABI verifizieren), Debug Runtime /MTd (Multi-threaded Debug), Release
/MT (Multi-threaded); im Ausgangsprojekt /MDd und /MD. SDK zunächst in der
passenden älteren Sprachversion bauen; C++20 als separate Portierungsaufgabe.
Keine Debug/Release-Mischung, keine Iterator-Checks abschalten, keine
Pointertruncation-Warnungen ignorieren. Header und LIB als zusammengehöriges
Paar in getrennte Output-/Include-Verzeichnisse legen, nie die Extern-Junction
überschreiben (sie zeigt auf Original-SRC). Keine vollständige x64-Portierung
oder erfolgreiche Kompilierung behaupten, bevor diese Schritte getestet sind.

## C. Fehler im 4.1-Code untersuchen und beheben

Im geprüften Commit:
- Source/SourceCode/Branch.cpp Zeile 513: fTest teilt durch
  (m_fLastBranch - m_fFirstBranch) ohne Nullprüfung. Ein analoger späterer
  Pfad prüft bereits Gleichheit.
- Source/SourceCode/LibSpline_Source/IdvSpline.cpp Zeilen 114/147:
  stBezierSpline::Evaluate und EvaluateWithoutVariance casten den Parameter
  vor dem Tabellenzugriff zu int. NaN/Inf/außerhalb [0,1] sind gefährlich.

Vorgeschlagener minimaler Root-Fix: fTest bei exakt null Branch-Span auf
0.0f setzen (definierter Anfang des Profils), sonst normal berechnen.
Beide Evaluate-Varianten vor dem Cast mit std::isfinite prüfen, nicht-finite
Werte protokollieren bzw. definiert behandeln; anschließend auf [0,1]
begrenzen. LUT-Größe und nClosest+1 prüfen; degenerierte Kurven auch bei
der Erstellung prüfen. Dazu <cmath>, ggf. <algorithm> und Tests.
Das ist ein eigener Fixvorschlag, nicht der verifizierte Old-Metin2-Patch.
Erfolg muss durch Referenzgeometrie und echte SPT belegt werden. Eine reine
Index-Klemme ohne Root-Fix reicht nicht.

## D. Testen und integrieren

Vor dem Einbau isolierten SpeedTreeTest.cpp (bereits lokal unter
%TEMP%/AmphySpeedTreeTest) gegen *neuen* SpeedTreeRT.h und neue x64-LIB
kompilieren. VS x64 Developer PowerShell, /MTd, /MACHINE:X64. SDK-API
ggf. anpassen. dumpbin /headers und /directives prüfen. Alle 87 SPT mit
Seed 1 wiederholen, danach zusätzliche Seeds, finite Geometrie, LODs,
UV, Bounding Boxes, Material-/Alpha-/Leaf-Daten, Kollisionen gegen bisherige
84 erfolgreiche Modelle vergleichen. Die 3 Farnmodelle müssen sichtbar
und plausibel werden, nicht einfach nur exit 0 liefern. Erst danach
Client/Editor-Wrapper portieren: alte CIdvBezierSpline-Klasse vs 4.1
stBezierSpline, Geometrie- und Kollisions-API ggf. unterschiedlich. 4.1 ist
kein garantierter binärer Ersatz. Include und Library Search Paths im
isolierten Checkout explizit umstellen; bei Fehler zurück zum alten SDK.
Client und Editor vollständig neu kompilieren, Map öffnen/speichern/
erneut öffnen, Originaldaten und Kollisionen vergleichen. Guard erst
entfernen, wenn alle Gates erfüllt sind. Eine failfast-Assertion nicht mit
try/catch umgehen. Künftiger Validator in separatem Prozess, Cache nach
Assethash/SDKhash/Seed, Diagnose und Platzhalter; Export bei unbekannter
Kollision blockieren.

## E. Vegetation-Roadmap

V1-V10 (SPT->GR2/DDS, AMPHYVEG, AMPHYCOL, GPU-Wind, Instancing, Streaming,
Painter, Benchmark, Migration) sind im Hauptentwicklungsrepo dokumentiert:
https://github.com/Amphylein/AC_work/blob/feature/advanced-3d-physics/README_VEGETATION.md
W1-W13 und P4-P9 bleiben unverändert. V1 vorziehen, wenn es den Editor blockiert.
