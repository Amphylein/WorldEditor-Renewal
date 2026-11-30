// GPL-3.0
#pragma once
#include <windows.h>
#include <d3d9.h>
#include <vector>
#include <string>
class CWorldEditorDoc;
class CMainFrame;
namespace AmphyUI {
constexpr UINT CommandMessage=WM_APP+0x3a1;
enum Command : WPARAM { Toggle=1, NewMap, OpenMap, SaveMap, Undo, Redo, MapMode, ObjectMode, EffectMode, FlyMode,
    LegacyPanel, MapFile, Terrain, Properties, Environment, Attributes, Compile, LoadPhysics, LoadOverlay, ClearOverlay,
    Collision, PatchGrid, Wireframe, BrushSize, BrushSizeY, BrushStrength, BrushShape, BrushType, ChooseAsset, Chrome, PlayStart, PlayStop, CreateMap, PlayStartAt, PlayChooseModel };
struct Asset { DWORD crc; std::string name; };
struct NewMapRequest { char name[49]{}; int x=1,y=1; bool jolt=true; };
bool TakeNewMapRequest(NewMapRequest& request);
struct PlaySpawnRequest { float x=0,y=0,z=0; unsigned long long generation=0; };
bool TakePlaySpawnRequest(PlaySpawnRequest& request);
bool Enabled();
bool Ready();
void ToggleEnabled();
void Shutdown();
void BeforeReset();
bool HandleMessage(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp);
bool CaptureKeyboard();
bool CanToggle();
void Render(HWND hwnd,IDirect3DDevice9* device,CWorldEditorDoc& doc,CMainFrame& frame);
}
