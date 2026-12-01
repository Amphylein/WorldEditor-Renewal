// GPL-3.0. W9 native map display, incremental after ImGui map file workspace.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "Scene/SceneMap.h",
    "old": "\t\tvoid SetGuildAreaRendering (bool bOn);",
    "new": "\t\tvoid SetGuildAreaRendering (bool bOn);\n        // Rendering state belongs to the scene, not MFC checkboxes.\n        // Wireframe is owned by CMapManagerAccessor and handled by the dispatcher.\n        enum class ModernMapViewOption : unsigned {\n            Wireframe, MeterGrid, MapBounds, PatchGrid, Characters, Objects, LegacyCollision, Shadows, Terrain, Water, Compass, GuildAreas, Count\n        };\n        bool GetModernMapViewOption(ModernMapViewOption option) const {\n            switch(option){\n                case ModernMapViewOption::MeterGrid:return m_bMeterGridOn;\n                case ModernMapViewOption::MapBounds:return m_bMapBoundGridOn;\n                case ModernMapViewOption::PatchGrid:return m_bPatchGridOn;\n                case ModernMapViewOption::Characters:return m_bCharacterRenderingOn;\n                case ModernMapViewOption::Objects:return m_bObjectRenderingOn;\n                case ModernMapViewOption::LegacyCollision:return m_bObjectCollisionRenderingOn;\n                case ModernMapViewOption::Shadows:return m_bShadowRenderingOn;\n                case ModernMapViewOption::Terrain:return m_bTerrainRenderingOn;\n                case ModernMapViewOption::Water:return m_bWaterRenderingOn;\n                case ModernMapViewOption::Compass:return m_bCompassOn;\n                case ModernMapViewOption::GuildAreas:return m_bGuildAreaRenderingOn;\n                default:return false;\n            }\n        }\n        void SetModernMapViewOption(ModernMapViewOption option,bool enabled){\n            switch(option){\n                case ModernMapViewOption::MeterGrid:SetMeterGrid(enabled);break;\n                case ModernMapViewOption::MapBounds:SetMapBoundGrid(enabled);break;\n                case ModernMapViewOption::PatchGrid:SetPatchGrid(enabled);break;\n                case ModernMapViewOption::Characters:SetCharacterRendering(enabled);break;\n                case ModernMapViewOption::Objects:SetObjectRendering(enabled);break;\n                case ModernMapViewOption::LegacyCollision:SetObjectCollisionRendering(enabled);break;\n                case ModernMapViewOption::Shadows:SetObjectShadowRendering(enabled);break;\n                case ModernMapViewOption::Terrain:SetTerrainRendering(enabled);break;\n                case ModernMapViewOption::Water:SetWaterRendering(enabled);break;\n                case ModernMapViewOption::Compass:SetCompass(enabled);break;\n                case ModernMapViewOption::GuildAreas:SetGuildAreaRendering(enabled);break;\n                default:break;\n            }\n        }"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetMapFileStatus(const char* status);",
    "new": "void SetMapFileStatus(const char* status);\ninline constexpr Command SetMapViewOption=static_cast<Command>(0x5a01);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include \"MainFrm.h\"",
    "new": "#include \"MainFrm.h\"\n#include \"../DataCtrl/MapAccessorOutdoor.h\""
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool contains(const std::string& value,const char* pattern) {",
    "new": "void mapDisplayControls(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){\n    if(!ImGui::CollapsingHeader(\"Map display and information\",ImGuiTreeNodeFlags_DefaultOpen))return;\n    if(!map||!scene||!map->IsMapReady()){\n        ImGui::TextDisabled(\"No map loaded.\");return;\n    }\n    auto* outdoor=map->GetMapOutdoorPtr();\n    if(!outdoor)return;\n    const auto& name=outdoor->GetName();\n    DWORD baseX=0,baseY=0;outdoor->GetBaseXY(&baseX,&baseY);\n    short countX=0,countY=0;outdoor->GetTerrainCount(&countX,&countY);\n    ImGui::TextWrapped(\"Map: %s\",name.c_str());\n    ImGui::Text(\"Sectors: %d x %d\",int(countX),int(countY));\n    ImGui::Text(\"Base XY: %lu / %lu cm\",static_cast<unsigned long>(baseX),static_cast<unsigned long>(baseY));\n    ImGui::Text(\"View radius: %.2f m\",double(outdoor->GetViewRadius())*CTerrainImpl::CELLSCALE/100.0);\n    ImGui::Text(\"Terrain cell: %.2f m\",double(CTerrainImpl::CELLSCALE)/100.0);\n    ImGui::Text(\"Max encoded height: %.2f m\",double(outdoor->GetHeightScale())*65535.0/100.0);\n    ImGui::TextWrapped(\"Environment: %s\",outdoor->GetEnvironmentDataName().c_str());\n    ImGui::Text(\"Mode: %s\",map->IsAbsoluteObjectZ()?\"Jolt / absolute Z\":\"Legacy terrain relative\");\n    ImGui::SeparatorText(\"Viewport visibility\");\n    using Option=CSceneMap::ModernMapViewOption;\n    struct Row { Option option;const char* label; };\n    static const Row rows[]={\n        {Option::Wireframe,\"Wireframe\"},\n        {Option::MeterGrid,\"Meter grid\"},\n        {Option::MapBounds,\"Map boundary grid\"},\n        {Option::PatchGrid,\"Patch grid\"},\n        {Option::Characters,\"Characters\"},\n        {Option::Objects,\"Objects\"},\n        {Option::LegacyCollision,\"Legacy object collision\"},\n        {Option::Shadows,\"Object shadows\"},\n        {Option::Terrain,\"Terrain\"},\n        {Option::Water,\"Water\"},\n        {Option::Compass,\"Compass\"},\n        {Option::GuildAreas,\"Guild areas\"}\n    };\n    ImGui::BeginDisabled(!inMap||scene->PlaytestPreparing());\n    for(const auto& row:rows){\n        bool enabled=row.option==Option::Wireframe?outdoor->IsWireframe():scene->GetModernMapViewOption(row.option);\n        if(ImGui::Checkbox(row.label,&enabled))\n            post(SetMapViewOption,static_cast<LPARAM>(static_cast<unsigned>(row.option)|(enabled?0x100u:0u)));\n    }\n    ImGui::EndDisabled();\n    if(!inMap)ImGui::TextDisabled(\"Switch to Map workspace to edit display options.\");\n    ImGui::TextDisabled(\"Legacy object collision is separate from the Jolt overlay.\");\n}\nbool contains(const std::string& value,const char* pattern) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        button(\"Toggle legacy panels\",LegacyPanel);",
    "new": "        mapDisplayControls(map,scene,inMap);\n        button(\"Toggle legacy panels\",LegacyPanel);"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case Undo:OnUndo();break;case Redo:OnRedo();break;",
    "new": "        case SetMapViewOption:{\n            if(!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||\n                value<0||value>0x1ff)break;\n            using Option=CSceneMap::ModernMapViewOption;\n            const auto index=static_cast<unsigned>(value)&0xffu;\n            if(index>=static_cast<unsigned>(Option::Count))break;\n            const auto option=static_cast<Option>(index);\n            const bool enabled=(value&0x100)!=0;\n            if(option==Option::Wireframe)map->SetWireframe(enabled);\n            else scene->SetModernMapViewOption(option,enabled);\n            // Transitional fallback mirror only; do not dispatch WM_COMMAND.\n            const UINT ids[]={\n                IDC_MAP_TERRAIN_OPTION_WIRE_FRAME,\n                IDC_CHECK_GRID,\n                IDC_CHECK_GRID2,\n                IDC_CHECK_PATCH_GRID,\n                IDC_CHECK_CHARACTER,\n                IDC_MAP_TERRAIN_OPTION_OBJECT,\n                IDC_MAP_TERRAIN_OPTION_OBJECT_COLLISION,\n                IDC_MAP_TERRAIN_OPTION_OBJECT_SHADOW,\n                IDC_MAP_TERRAIN_OPTION_TERRAIN,\n                IDC_CHECK_WATER,\n                IDC_CHECK_COMPASS,\n                IDC_MAP_TERRAIN_GUILD_AREA\n            };\n            static_assert(sizeof(ids)/sizeof(ids[0])==static_cast<unsigned>(Option::Count),\"View option mapping\");\n            auto& legacy=m_wndMapCtrlBar.m_pageFile;\n            if(legacy.GetSafeHwnd())legacy.CheckDlgButton(ids[index],enabled?BST_CHECKED:BST_UNCHECKED);\n            break;\n        }\n        case Undo:OnUndo();break;case Redo:OnRedo();break;"
  }
];

function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const paths=[...new Set(edits.map(e=>e.path))];
function editorPath(root,relative){
    if(!paths.includes(relative))throw Error('Unexpected restore path: '+relative);
    const file=fs.realpathSync(path.join(root,'metin2_client','Srcs','Client','WorldEditor',relative));
    const rel=path.relative(root,file);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Source outside isolated checkout: '+file);
    return file;
}
function writeAll(entries,key,rollbackKey){
    try{for(const entry of entries)fs.writeFileSync(entry.file,entry[key]);}
    catch(error){
        const failures=[];
        for(const entry of entries)try{fs.writeFileSync(entry.file,entry[rollbackKey]);}catch(e){failures.push(entry.file+': '+e.message);}
        if(failures.length)throw Error(error.message+'; rollback errors: '+failures.join('; '));
        throw error;
    }
}
function main(){
    const args=process.argv.slice(2);
    if(!args[0]||args.length>3||args[1]&&!['--check','--restore'].includes(args[1])||
        (args[1]==='--restore'&&!args[2])||(args[2]&&args[1]!=='--restore'))
        throw Error('Usage: node tools/install-imgui-map-display.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-map-display-backup-'))
            throw Error('Use a backup produced by this installer in the checkout root');
        const manifest=JSON.parse(fs.readFileSync(path.join(backup,'restore.json'),'utf8'));
        if(manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length||
            manifest.files.length>paths.length||new Set(manifest.files.map(e=>e.path)).size!==manifest.files.length)
            throw Error('Invalid restore manifest');
        const entries=manifest.files.map((e,i)=>{
            const file=editorPath(root,e.path),current=fs.readFileSync(file),original=fs.readFileSync(path.join(backup,i+'.bak'));
            if(sha(current)!==e.after||sha(original)!==e.before)throw Error('Restore refused: changed source or backup '+e.path);
            return {file,current,original};
        });
        writeAll(entries,'original','current');console.log('[OK] Restored '+entries.length+' source files');return;
    }
    const entries=paths.map(p=>({path:p,file:editorPath(root,p)}));
    for(const e of entries)e.original=fs.readFileSync(e.file);
    const sources=Object.fromEntries(entries.map(e=>[e.path,e.original.toString('latin1')]));
    if(!sources['ModernUI/ModernUI.h'].includes('FileExportMdc=0x5a00')||
        !sources['MainFrm.cpp'].includes('TakeMapFileRequest(static_cast<Command>(command),request)'))
        throw Error('Install W9 ImGui map files first; do not rerun earlier stages');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui map display already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-map-display-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui map display installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
