// GPL-3.0. Apply to the isolated editor checkout after modern input,
// object transforms, gizmo, live physics and the current playtest overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include \"ObjectTransforms.h\"",
    "new": "#include \"ObjectTransforms.h\"\n#include \"../DataCtrl/SafeFileOutput.h\"\n#include <sstream>\n#include <locale>"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool workspaceStyleDirty=false,workspaceRestorePending=false;",
    "new": "bool workspaceStyleDirty=false,workspaceRestorePending=false;\nstd::string workspacePreferenceStatus;\nvoid saveWorkspacePreferences();\nvoid loadWorkspacePreferences();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    ImGui::TextDisabled(\"Docking is restored on the next launch.\");",
    "new": "    if(ImGui::MenuItem(\"Save UI preferences\"))saveWorkspacePreferences();\n    if(!workspacePreferenceStatus.empty())ImGui::TextWrapped(\"%s\",workspacePreferenceStatus.c_str());\n    ImGui::TextDisabled(\"Docking is restored on the next launch.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// Separate bounded user settings, not part of any map or property file.\nvoid saveWorkspacePreferences(){\n    try{\n        const DWORD flags=::GetFileAttributesW(L\"amphy-editor-preferences.txt\");\n        if(flags!=INVALID_FILE_ATTRIBUTES&&(flags&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT)))\n            throw std::runtime_error(\"Preferences target is not a plain file\");\n        std::ostringstream stream;stream.imbue(std::locale::classic());\n        stream<<\"AMPHY_WORKSPACE_1\\n\"<<workspacePreset<<' '<<workspaceTheme<<' '<<workspaceScale<<' '\n              <<workspaceAssetType<<' '<<workspaceAssetView<<' '<<int(workspaceAssetGrid)<<' '<<workspaceTileWidth<<'\\n';\n        stream<<workspaceFavorites.size()<<'\\n';\n        for(DWORD id:workspaceFavorites)stream<<id<<'\\n';\n        stream<<workspaceRecent.size()<<'\\n';\n        for(DWORD id:workspaceRecent)stream<<id<<'\\n';\n        const auto bytes=stream.str();\n        AmphyEditor::SafeFileOutput output(std::filesystem::path(L\"amphy-editor-preferences.txt\"));\n        if(!output.Get()||fwrite(bytes.data(),1,bytes.size(),output.Get())!=bytes.size()||!output.Commit(true))\n            throw std::runtime_error(\"Could not save preferences\");\n        workspacePreferenceStatus=\"Preferences saved.\";\n    }catch(const std::exception& e){workspacePreferenceStatus=e.what();}\n}\nvoid loadWorkspacePreferences(){\n    workspacePreferenceStatus.clear();\n    try{\n        const DWORD flags=::GetFileAttributesW(L\"amphy-editor-preferences.txt\");\n        if(flags==INVALID_FILE_ATTRIBUTES)return;\n        if(flags&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT))throw std::runtime_error(\"Preferences file refused\");\n        std::ifstream file(std::filesystem::path(L\"amphy-editor-preferences.txt\"),std::ios::binary|std::ios::ate);\n        const auto size=file.tellg();\n        if(!file||size<=0||size>128*1024)throw std::runtime_error(\"Preferences file size invalid\");\n        std::string bytes(static_cast<size_t>(size),'\\0');file.seekg(0);\n        if(!file.read(bytes.data(),static_cast<std::streamsize>(bytes.size())))throw std::runtime_error(\"Preferences read failed\");\n        std::istringstream input(bytes);input.imbue(std::locale::classic());\n        std::string version,extra;int preset=0,themeIndex=0,kind=0,view=0,grid=0;\n        float scale=1.f,tile=150.f;size_t favorites=0,recent=0;\n        if(!(input>>version>>preset>>themeIndex>>scale>>kind>>view>>grid>>tile>>favorites)||\n            version!=\"AMPHY_WORKSPACE_1\"||preset<0||preset>=8||themeIndex<0||themeIndex>=3||\n            !std::isfinite(scale)||scale<.8f||scale>1.8f||kind<0||kind>=6||view<0||view>=3||\n            grid<0||grid>1||!std::isfinite(tile)||tile<100.f||tile>240.f||favorites>4096)\n            throw std::runtime_error(\"Invalid preferences header\");\n        std::set<DWORD> favoriteIds;std::vector<DWORD> recentIds;\n        auto id=[&](){\n            unsigned long long value=0;\n            if(!(input>>value)||!value||value>0xffffffffull)throw std::runtime_error(\"Invalid property ID in preferences\");\n            return static_cast<DWORD>(value);\n        };\n        for(size_t i=0;i<favorites;++i)favoriteIds.insert(id());\n        if(!(input>>recent)||recent>64)throw std::runtime_error(\"Invalid recent asset count\");\n        for(size_t i=0;i<recent;++i){\n            const auto value=id();\n            if(std::find(recentIds.begin(),recentIds.end(),value)==recentIds.end())recentIds.push_back(value);\n        }\n        if(input>>extra)throw std::runtime_error(\"Unexpected preferences data\");\n        // Publish only after validating the complete document.\n        workspacePreset=preset;workspaceTheme=themeIndex;workspaceScale=scale;\n        workspaceAssetType=kind;workspaceAssetView=view;workspaceAssetGrid=grid!=0;workspaceTileWidth=tile;\n        workspaceFavorites=std::move(favoriteIds);workspaceRecent=std::move(recentIds);\n        workspacePreferenceStatus=\"Preferences loaded.\";\n    }catch(const std::exception& e){workspacePreferenceStatus=std::string(\"Preferences ignored: \")+e.what();}\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(layoutAttributes!=INVALID_FILE_ATTRIBUTES&&!workspaceRestorePending)io.IniFilename=nullptr;\n    theme(hwnd);",
    "new": "    if(layoutAttributes!=INVALID_FILE_ATTRIBUTES&&!workspaceRestorePending)io.IniFilename=nullptr;\n    loadWorkspacePreferences();\n    theme(hwnd);"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "struct SceneObjectRequest {\n    std::string mapName;\n    unsigned long long generation=0;\n    WORD sectorX=0,sectorY=0;\n    DWORD index=0,crc=0,count=0;\n    std::array<float,7> transform{};\n    bool focus=false,extend=false,sameModel=false;\n};",
    "new": "struct SceneObjectIdentity {\n    std::string mapName;\n    unsigned long long generation=0;\n    WORD sectorX=0,sectorY=0;\n    DWORD index=0,crc=0,count=0;\n    std::array<float,7> transform{};\n    bool operator==(const SceneObjectIdentity&) const=default;\n};\nstruct SceneObjectRequest : SceneObjectIdentity {\n    bool focus=false,extend=false,sameModel=false;\n    std::vector<SceneObjectIdentity> range;\n};"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool queueSceneObject(const SceneObjectRow& row,bool focus,bool extend=false,bool sameModel=false){",
    "new": "SceneObjectIdentity sceneRangeAnchor;\nbool sceneRangeAnchorValid=false,sceneOnlySelected=false;\nint sceneLabelLimit=2500;\nbool queueSceneObject(const SceneObjectRow& row,bool focus,bool extend=false,bool sameModel=false,\n    std::vector<SceneObjectIdentity> range={}){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    pendingSceneObject.sameModel=sameModel;sceneObjectPending=true;",
    "new": "    pendingSceneObject.sameModel=sameModel;pendingSceneObject.range=std::move(range);sceneObjectPending=true;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(contains(row.id,sceneSearch)||contains(row.name,sceneSearch)||contains(std::to_string(row.key.crc),sceneSearch))",
    "new": "            if((!sceneOnlySelected||row.selected)&&(contains(row.id,sceneSearch)||contains(row.name,sceneSearch)||contains(std::to_string(row.key.crc),sceneSearch)))"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(!row.selected&&visible>=2500)continue;",
    "new": "        if(!row.selected&&visible>=static_cast<unsigned>(sceneLabelLimit))continue;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::Checkbox(\"Show object IDs in viewport\",&showSceneObjectIds);",
    "new": "        ImGui::Checkbox(\"Show object IDs in viewport\",&showSceneObjectIds);\n        if(showSceneObjectIds)ImGui::SliderInt(\"Label limit\",&sceneLabelLimit,100,2500);\n        if(ImGui::Checkbox(\"Selected only\",&sceneOnlySelected))sceneObjectSnapshot.filterValid=false;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"Click: select. Ctrl-click: toggle multi-selection. Double-click: center camera. IDs = sector / object index; not permanent saved IDs.\");",
    "new": "            ImGui::TextWrapped(\"Click: select. Ctrl-click: toggle. Shift-click: select visible range. Double-click: focus. IDs are sector/index, not permanent.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                    if(ImGui::Selectable(row.id.c_str(),row.selected,ImGuiSelectableFlags_SpanAllColumns|ImGuiSelectableFlags_AllowDoubleClick))\n                        queueSceneObject(row,ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left),ImGui::GetIO().KeyCtrl);",
    "new": "                    if(ImGui::Selectable(row.id.c_str(),row.selected,ImGuiSelectableFlags_SpanAllColumns|ImGuiSelectableFlags_AllowDoubleClick)){\n                        const bool focus=ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left);\n                        if(ImGui::GetIO().KeyShift&&!focus&&sceneRangeAnchorValid){\n                            const auto anchor=std::find_if(visible.begin(),visible.end(),[&](size_t i){\n                                return static_cast<const SceneObjectIdentity&>(sceneRows[i].key)==sceneRangeAnchor;\n                            });\n                            if(anchor==visible.end()){\n                                sceneObjectStatus=\"Range anchor changed or is hidden. Click a new anchor first.\";\n                            }else{\n                                const int anchorIndex=static_cast<int>(anchor-visible.begin());\n                                const int first=(std::min)(anchorIndex,k),last=(std::max)(anchorIndex,k);\n                                if(last-first+1>512)sceneObjectStatus=\"Range limit is 512 objects.\";\n                                else{\n                                    std::vector<SceneObjectIdentity> range;range.reserve(last-first+1);\n                                    for(int j=first;j<=last;++j)range.push_back(sceneRows[visible[static_cast<size_t>(j)]].key);\n                                    queueSceneObject(row,false,false,false,std::move(range));\n                                }\n                            }\n                        }else if(queueSceneObject(row,focus,ImGui::GetIO().KeyCtrl)){\n                            sceneRangeAnchor=row.key;sceneRangeAnchorValid=true;\n                        }\n                    }"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        // Build the complete set before altering selection. The limit keeps",
    "new": "        // Validate every member of a range against the live object records\n        // before clearing the current selection. No partial range selection.\n        std::vector<std::pair<CAreaAccessor*,DWORD>> rangeSelection;\n        if(!r.range.empty()){\n            if(r.range.size()>512||r.sameModel||r.focus||r.extend){\n                SetSceneObjectResult(\"Invalid range selection.\");return;\n            }\n            for(const auto& key:r.range){\n                CAreaAccessor* area=nullptr;\n                if(key.mapName!=r.mapName||key.generation!=r.generation){\n                    SetSceneObjectResult(\"Range belongs to a different map.\");return;\n                }\n                for(BYTE slot=0;slot<9;++slot){\n                    CAreaAccessor* candidate=nullptr;\n                    if(!map->GetArea(slot,&candidate)||!candidate)continue;\n                    WORD x=0,y=0;candidate->GetCoordinate(&x,&y);\n                    if(x==key.sectorX&&y==key.sectorY){area=candidate;break;}\n                }\n                const CArea::TObjectData* item=nullptr;\n                if(!area||area->GetObjectDataCount()!=key.count||key.index>=key.count||\n                    !area->GetObjectDataPointer(key.index,&item)||!item||item->dwCRC!=key.crc||\n                    std::array<float,7>{item->Position.x,item->Position.y,item->Position.z,item->m_fHeightBias,\n                        item->m_fYaw,item->m_fPitch,item->m_fRoll}!=key.transform||\n                    std::any_of(key.transform.begin(),key.transform.end(),[](float v){return !std::isfinite(v);})){\n                    SetSceneObjectResult(\"Range changed or unloaded; select again.\");return;\n                }\n                const auto pair=std::make_pair(area,key.index);\n                if(std::find(rangeSelection.begin(),rangeSelection.end(),pair)!=rangeSelection.end()){\n                    SetSceneObjectResult(\"Duplicate range member.\");return;\n                }\n                rangeSelection.push_back(pair);\n            }\n        }\n        // Build the complete set before altering selection. The limit keeps"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        if(r.sameModel){map->CancelSelect();for(const auto& item:same)item.first->SelectObject(item.second);}",
    "new": "        if(!rangeSelection.empty()){map->CancelSelect();for(const auto& item:rangeSelection)item.first->SelectObject(item.second);}\n        else if(r.sameModel){map->CancelSelect();for(const auto& item:same)item.first->SelectObject(item.second);}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        static float moveX=0,moveY=0;",
    "new": "        static float moveX=0,moveY=0,deltaGrid=25.f;\n        static bool snapDeltas=false;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::InputFloat(\"Move Y (cm)\",&moveY,1,100,\"%.2f\");",
    "new": "            ImGui::InputFloat(\"Move Y (cm)\",&moveY,1,100,\"%.2f\");\n            if(single)ImGui::Text(\"Current XY: %.2f / %.2f cm\",t[0],t[1]);\n            ImGui::Checkbox(\"Snap XY delta to grid\",&snapDeltas);\n            if(snapDeltas)ImGui::DragFloat(\"Delta grid (cm)\",&deltaGrid,1.f,1.f,1000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                r.dx=moveX;r.dy=moveY;",
    "new": "                r.dx=moveX;r.dy=moveY;\n                if(snapDeltas&&std::isfinite(deltaGrid)&&deltaGrid>=1.f&&deltaGrid<=1000.f){\n                    r.dx=std::round(r.dx/deltaGrid)*deltaGrid;r.dy=std::round(r.dy/deltaGrid)*deltaGrid;\n                }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "sceneObjectStatus.clear();sceneObjectSnapshot={};sceneObjectRefresh=true;",
    "new": "sceneObjectStatus.clear();sceneObjectSnapshot={};sceneObjectRefresh=true;\n    sceneRangeAnchor={};sceneRangeAnchorValid=false;sceneOnlySelected=false;sceneLabelLimit=2500;"
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-imgui-workflow2-selection.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(editor,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 if(!sources['ModernUI/ModernUI.cpp'].includes('drawWorkspaceAssetGrid')||
    !sources['MainFrm.cpp'].includes('Matching loaded instances selected.'))
  throw Error('Install workflow2 and workflow2 gallery first');
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Workflow selection preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-workflow2-selection-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Workflow selection installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
