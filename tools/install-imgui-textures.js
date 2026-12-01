// GPL-3.0. W9 native ImGui texture set management.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.h",
    "old": "bool TakePlaySpawnRequest(PlaySpawnRequest& request);",
    "new": "bool TakePlaySpawnRequest(PlaySpawnRequest& request);\ninline constexpr Command EditTerrainTexture=static_cast<Command>(0x5a02);\nstruct TerrainTextureRequest {\n    unsigned long index=0,count=0;\n    unsigned long long generation=0;\n    std::string mapName,setName,originalName;\n    char path[MAX_PATH]{};\n    float uScale=4.f,vScale=4.f,uOffset=0.f,vOffset=0.f;\n    int begin=0,end=0;\n    bool splat=true;\n};\nbool TakeTerrainTextureRequest(TerrainTextureRequest& request);\nbool ValidTerrainTextureParameters(const TerrainTextureRequest& request);\nvoid SetTerrainTextureStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// Keep only value-owned drafts; never retain a texture or device pointer.\nTerrainTextureRequest textureDraft,pendingTexture;\nbool texturePending=false;\nstd::string textureStatus;\nvoid beginTerrainTextureEdit(CMapManagerAccessor* map,unsigned long index){\n    auto* set=CTerrain::GetTextureSet();\n    auto* outdoor=map->GetMapOutdoorPtr();\n    if(!set||!outdoor||index>=set->GetTextureCount())return;\n    textureDraft=TerrainTextureRequest{};\n    textureDraft.index=index;textureDraft.count=set->GetTextureCount();\n    textureDraft.generation=map->GetCollisionOverlayGeneration();\n    textureDraft.mapName=outdoor->GetName();\n    textureDraft.setName=set->GetFileName();\n    if(index){\n        const auto& t=set->GetTexture(index);\n        textureDraft.originalName=t.stFilename;\n        textureDraft.uScale=t.UScale;textureDraft.vScale=t.VScale;\n        textureDraft.uOffset=t.UOffset;textureDraft.vOffset=t.VOffset;\n        textureDraft.splat=t.bSplat;textureDraft.begin=t.Begin;textureDraft.end=t.End;\n    }\n    ImGui::OpenPopup(\"Terrain texture properties\");\n}\nvoid terrainTextureTools(CMapManagerAccessor* map,CSceneMap* scene){\n    if(!ImGui::CollapsingHeader(\"Texture set management\",ImGuiTreeNodeFlags_DefaultOpen))return;\n    auto* set=CTerrain::GetTextureSet();\n    if(!map||!map->IsMapReady()||!scene||!set){ImGui::TextDisabled(\"No texture set loaded.\");return;}\n    const unsigned long count=set->GetTextureCount();\n    ImGui::TextWrapped(\"Texture set: %s\",set->GetFileName());\n    ImGui::Text(\"Textures: %lu / 255\",count?count-1:0ul);\n    static int selected=1;\n    selected=count>1?(std::max)(1,(std::min)(selected,int((std::min)(count,256ul))-1)):0;\n    const bool busy=scene->PlaytestPreparing()||texturePending;\n    ImGui::BeginDisabled(busy);\n    if(selected&&ImGui::BeginCombo(\"Texture index\",set->GetTexture(selected).stFilename.c_str())){\n        for(unsigned long i=1;i<(std::min)(count,256ul);++i){\n            ImGui::PushID(static_cast<int>(i));\n            if(ImGui::Selectable(set->GetTexture(i).stFilename.c_str(),selected==int(i)))selected=int(i);\n            ImGui::PopID();\n        }\n        ImGui::EndCombo();\n    }\n    ImGui::BeginDisabled(selected==0);\n    if(ImGui::Button(\"Edit selected texture\"))beginTerrainTextureEdit(map,static_cast<unsigned long>(selected));\n    ImGui::EndDisabled();\n    ImGui::SameLine();\n    ImGui::BeginDisabled(count==0||count>=256);\n    if(ImGui::Button(\"Add texture\"))beginTerrainTextureEdit(map,0);\n    ImGui::EndDisabled();\n    ImGui::EndDisabled();\n    ImGui::TextWrapped(\"Changes affect this texture set. Save map to persist. Other maps referencing the same set may also be affected.\");\n    ImGui::TextDisabled(\"Deletion is disabled: indices in existing tile maps must not shift.\");\n    if(!textureStatus.empty())ImGui::TextWrapped(\"%s\",textureStatus.c_str());\n    if(ImGui::BeginPopupModal(\"Terrain texture properties\",nullptr,ImGuiWindowFlags_AlwaysAutoResize)){\n        panelRect();\n        auto& d=textureDraft;\n        if(!d.index){\n            ImGui::InputText(\"Image file path\",d.path,sizeof(d.path));\n            ImGui::TextWrapped(\"Enter an existing image resource path (for example a DDS file). No file is copied.\");\n        }else ImGui::TextWrapped(\"Index %lu: %s\",d.index,d.originalName.c_str());\n        ImGui::DragFloat(\"U scale\",&d.uScale,.05f,0.f,256.f,\"%.3f\",ImGuiSliderFlags_AlwaysClamp);\n        ImGui::DragFloat(\"V scale\",&d.vScale,.05f,0.f,256.f,\"%.3f\",ImGuiSliderFlags_AlwaysClamp);\n        ImGui::DragFloat(\"U offset\",&d.uOffset,.005f,0.f,1.f,\"%.4f\",ImGuiSliderFlags_AlwaysClamp);\n        ImGui::DragFloat(\"V offset\",&d.vOffset,.005f,0.f,1.f,\"%.4f\",ImGuiSliderFlags_AlwaysClamp);\n        ImGui::Checkbox(\"Splat\",&d.splat);\n        ImGui::BeginDisabled(!d.splat);\n        ImGui::SliderInt(\"Height begin (raw)\",&d.begin,0,65535);\n        ImGui::SliderInt(\"Height end (raw)\",&d.end,0,65535);\n        if(auto* outdoor=map->GetMapOutdoorPtr())\n            ImGui::TextDisabled(\"Height range: %.2f / %.2f m\",d.begin*outdoor->GetHeightScale()/100.f,d.end*outdoor->GetHeightScale()/100.f);\n        ImGui::EndDisabled();\n        const bool same=d.generation==map->GetCollisionOverlayGeneration()&&d.count==count&&\n            d.setName==set->GetFileName()&&map->GetMapOutdoorPtr()&&d.mapName==map->GetMapOutdoorPtr()->GetName();\n        if(!same)ImGui::TextWrapped(\"Map or texture set changed. Cancel and reopen.\");\n        ImGui::BeginDisabled(busy||!same||!ValidTerrainTextureParameters(d)||(!d.index&&!d.path[0]));\n        if(ImGui::Button(\"Apply\",ImVec2(130,0))){\n            pendingTexture=d;texturePending=true;\n            if(host&&::PostMessageW(host,CommandMessage,EditTerrainTexture,0))ImGui::CloseCurrentPopup();\n            else {texturePending=false;textureStatus=\"Could not queue texture edit.\";}\n        }\n        ImGui::EndDisabled();\n        ImGui::SameLine();\n        if(ImGui::Button(\"Cancel\",ImVec2(130,0)))ImGui::CloseCurrentPopup();\n        ImGui::EndPopup();\n    }\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeTerrainTextureRequest(TerrainTextureRequest& request){\n    if(!texturePending)return false;\n    request=pendingTexture;texturePending=false;pendingTexture=TerrainTextureRequest{};return true;\n}\nbool ValidTerrainTextureParameters(const TerrainTextureRequest& d){\n    return std::isfinite(d.uScale)&&std::isfinite(d.vScale)&&std::isfinite(d.uOffset)&&std::isfinite(d.vOffset)&&\n        d.uScale>=0.f&&d.uScale<=256.f&&d.vScale>=0.f&&d.vScale<=256.f&&\n        d.uOffset>=0.f&&d.uOffset<=1.f&&d.vOffset>=0.f&&d.vOffset<=1.f&&\n        d.begin>=0&&d.begin<=65535&&d.end>=0&&d.end<=65535;\n}\nvoid SetTerrainTextureStatus(const char* status){textureStatus=status?status:\"\";}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    fileDialogRequested=false;filePending=false;pendingFile=MapFileRequest{};mapCandidates.clear();fileError.clear();fileStatus.clear();",
    "new": "    fileDialogRequested=false;filePending=false;pendingFile=MapFileRequest{};mapCandidates.clear();fileError.clear();fileStatus.clear();\n    texturePending=false;pendingTexture=TerrainTextureRequest{};textureDraft=TerrainTextureRequest{};textureStatus.clear();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Advanced attributes / spawns\",Attributes);\n            ImGui::EndDisabled();",
    "new": "            button(\"Advanced attributes / spawns\",Attributes);\n            ImGui::EndDisabled();\n            terrainTextureTools(map,scene);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include <string>",
    "new": "#include <string>\n#include <cmath>"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case Chrome: {",
    "new": "        case EditTerrainTexture:{\n            TerrainTextureRequest r;\n            if(!TakeTerrainTextureRequest(r))return;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP){\n                SetTerrainTextureStatus(\"Texture edit canceled: editor state changed.\");return;\n            }\n            auto* set=CTerrain::GetTextureSet();\n            auto* outdoor=map->GetMapOutdoorPtr();\n            if(!set||!outdoor||r.generation!=map->GetCollisionOverlayGeneration()||r.count!=set->GetTextureCount()||\n                r.setName!=set->GetFileName()||r.mapName!=outdoor->GetName()||\n                r.index>=r.count||(r.index&&set->GetTexture(r.index).stFilename!=r.originalName)||\n                !ValidTerrainTextureParameters(r)||r.setName.empty()){\n                SetTerrainTextureStatus(\"Texture edit canceled: stale request or invalid values.\");return;\n            }\n            if(!r.index&&(r.count==0||r.count>=256)){\n                SetTerrainTextureStatus(\"Texture set capacity reached or invalid.\");return;\n            }\n            std::string filename=r.index?r.originalName:std::string(r.path);\n            if(filename.empty()||filename.size()>=MAX_PATH||filename.find('\"')!=std::string::npos||\n                std::any_of(filename.begin(),filename.end(),[](unsigned char c){return c<32;})){\n                SetTerrainTextureStatus(\"Invalid texture filename.\");return;\n            }\n            if(!r.index){\n                stl_lowers(filename);\n                auto normalize=[](std::string s){\n                    std::replace(s.begin(),s.end(),'\\\\','/');\n                    stl_lowers(s);return s;\n                };\n                const auto key=normalize(filename);\n                for(unsigned long i=1;i<r.count;++i)if(normalize(set->GetTexture(i).stFilename)==key){\n                    SetTerrainTextureStatus(\"Texture already exists in this set.\");return;\n                }\n            }\n            // Validate resource load before invoking the legacy Add/SetTexture methods.\n            auto& resources=CResourceManager::Instance();\n            if(!resources.IsFileExist(filename.c_str())){\n                SetTerrainTextureStatus(\"Image resource not found.\");return;\n            }\n            auto* resource=resources.GetResourcePointer(filename.c_str());\n            if(!resource||!resource->IsType(CGraphicImage::Type())){\n                SetTerrainTextureStatus(\"Resource is not a supported image.\");return;\n            }\n            CGraphicImageInstance probe;\n            probe.SetImagePointer(static_cast<CGraphicImage*>(resource));\n            if(probe.IsEmpty()||!probe.GetTexturePointer()||!probe.GetTexturePointer()->GetD3DTexture()){\n                SetTerrainTextureStatus(\"Image could not be loaded as a texture.\");return;\n            }\n            map->EditingEnd();\n            // The same native coordinate base used by AddTerrainTexture.\n            const float base=1.f/float(CTerrainImpl::PATCH_XSIZE*CTerrainImpl::CELLSCALE);\n            // SetTexture updates the existing slot's transform. AddTexture appends\n            // only. Never erase/reorder slots or reload unrelated texture resources.\n            const bool ok=r.index?\n                set->SetTexture(r.index,filename.c_str(),r.uScale,r.vScale,r.uOffset,r.vOffset,r.splat,\n                    static_cast<unsigned short>(r.begin),static_cast<unsigned short>(r.end),base):\n                set->AddTexture(filename.c_str(),r.uScale,r.vScale,r.uOffset,r.vOffset,r.splat,\n                    static_cast<unsigned short>(r.begin),static_cast<unsigned short>(r.end),base);\n            SetTerrainTextureStatus(ok?\"Texture set updated. Save map to persist.\":\"Texture update failed. Check editor log.\");\n            return;\n        }\n        case Chrome: {"
  },
  {
    "path": "MainFrm.cpp",
    "old": "#include \"DataCtrl/MapAccessorTerrain.h\"\n#include \"../GameLib/Property.h\"",
    "new": "#include \"DataCtrl/MapAccessorTerrain.h\"\n#include \"../GameLib/Property.h\"\n#include \"../EterLib/GrpImage.h\"\n#include \"../EterLib/GrpImageInstance.h\"\n#include \"../EterLib/ResourceManager.h\""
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
        throw Error('Usage: node tools/install-imgui-textures.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-textures-backup-'))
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
    if(!sources['MainFrm.cpp'].includes('request.texture,request.environment,&status')||
        !sources['ModernUI/ModernUI.cpp'].includes('chooseNewMapResource(')||
        !sources['MainFrm.cpp'].includes('VisitEditorProperties('))
        throw Error('Install W9 ImGui new map and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui texture set management already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-textures-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui texture set management installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
