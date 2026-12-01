// GPL-3.0. W9 multi-texture brush palette.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "\t\tvoid\t\t\t\tSetTextureBrushVector (std::vector<BYTE>& rTextureBrushNumberVector);",
    "new": "\t\tvoid\t\t\t\tSetTextureBrushVector (std::vector<BYTE>& rTextureBrushNumberVector);\n        const std::vector<BYTE>& ModernTextureBrushSelection() const { return m_TextureBrushNumberVector; }"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetTerrainTextureStatus(const char* status);",
    "new": "void SetTerrainTextureStatus(const char* status);\ninline constexpr Command PaintTexturePalette=static_cast<Command>(0x5a03);\nstruct TexturePaletteRequest {\n    unsigned long long generation=0;\n    std::string mapName,setName;\n    unsigned long count=0;\n    std::vector<BYTE> indices;\n    std::vector<std::string> filenames;\n    bool erase=false,blankOnly=false;\n};\nbool TakeTexturePaletteRequest(TexturePaletteRequest& request);\nvoid SetTexturePaletteStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "// Texture palette drafts are scoped to the current map and texture-set contents.\nTexturePaletteRequest pendingPalette;\nbool palettePending=false;\nstd::string paletteMap,paletteSet,paletteStatus;\nstd::vector<std::string> paletteNames;\nstd::array<bool,256> paletteSelected{};\nvoid texturePalette(CMapManagerAccessor* map,CSceneMap* scene){\n    ImGui::SeparatorText(\"Texture brush palette\");\n    auto* set=CTerrain::GetTextureSet();\n    auto* outdoor=map->GetMapOutdoorPtr();\n    if(!set||!outdoor||set->GetTextureCount()<2||set->GetTextureCount()>256){\n        ImGui::TextDisabled(\"No usable terrain textures.\");return;\n    }\n    const auto count=set->GetTextureCount();\n    std::vector<std::string> names;\n    names.reserve(count);\n    names.emplace_back();\n    for(unsigned long i=1;i<count;++i)names.push_back(set->GetTexture(i).stFilename);\n    if(paletteMap!=outdoor->GetName()||paletteSet!=set->GetFileName()||paletteNames!=names){\n        paletteMap=outdoor->GetName();paletteSet=set->GetFileName();paletteNames=names;\n        paletteSelected.fill(false);\n        for(BYTE i:map->ModernTextureBrushSelection())if(i>0&&i<count)paletteSelected[i]=true;\n        if(std::none_of(paletteSelected.begin(),paletteSelected.end(),[](bool selected){return selected;}))paletteSelected[1]=true;\n        paletteStatus.clear();\n    }\n    static bool blankOnly=false;\n    static char filter[160]{};\n    ImGui::InputTextWithHint(\"##textureFilter\",\"Filter texture paths\",filter,sizeof(filter));\n    const auto needle=std::string(filter);\n    auto matches=[&](const std::string& value){return contains(value,needle.c_str());};\n    if(ImGui::Button(\"Select visible\")){\n        for(unsigned long i=1;i<count;++i)if(matches(names[i]))paletteSelected[i]=true;\n    }\n    ImGui::SameLine();\n    if(ImGui::Button(\"Clear selection\"))paletteSelected.fill(false);\n    if(ImGui::BeginChild(\"##texturePalette\",ImVec2(0,180),ImGuiChildFlags_Borders)){\n        for(unsigned long i=1;i<count;++i){\n            if(!matches(names[i]))continue;\n            ImGui::PushID(static_cast<int>(i));\n            ImGui::Checkbox(\"##selected\",&paletteSelected[i]);\n            ImGui::SameLine();\n            ImGui::Text(\"%03lu\",i);ImGui::SameLine();\n            ImGui::TextUnformatted(names[i].c_str());\n            if(ImGui::IsItemHovered())ImGui::SetTooltip(\"%s\",names[i].c_str());\n            ImGui::PopID();\n        }\n    }\n    ImGui::EndChild();\n    TexturePaletteRequest request;\n    request.generation=map->GetCollisionOverlayGeneration();request.mapName=paletteMap;request.setName=paletteSet;request.count=count;\n    for(unsigned long i=1;i<count;++i)if(paletteSelected[i]){\n        request.indices.push_back(static_cast<BYTE>(i));request.filenames.push_back(names[i]);\n    }\n    ImGui::Text(\"%zu selected | %zu active brush indices\",request.indices.size(),map->ModernTextureBrushSelection().size());\n    if(map->isTextureEditing()){\n        const bool same=request.indices==map->ModernTextureBrushSelection();\n        ImGui::TextDisabled(\"%s\",same?\"Palette matches active brush\":\"Selection changed; apply paint or erase to arm\");\n    }\n    ImGui::Checkbox(\"Only blank tiles\",&blankOnly);\n    ImGui::TextWrapped(\"Paint distributes the selected textures randomly. Erase removes only the selected indices.\");\n    auto queue=[&](bool erase){\n        request.erase=erase;request.blankOnly=!erase&&blankOnly;\n        pendingPalette=request;palettePending=true;\n        if(!host||!::PostMessageW(host,CommandMessage,PaintTexturePalette,0)){\n            palettePending=false;paletteStatus=\"Could not queue texture brush.\";\n        }\n    };\n    ImGui::BeginDisabled(!scene||scene->PlaytestPreparing()||palettePending||request.indices.empty());\n    if(ImGui::Button(\"Paint selected textures\"))queue(false);\n    ImGui::SameLine();\n    if(ImGui::Button(\"Erase selected textures\"))queue(true);\n    ImGui::EndDisabled();\n    if(!paletteStatus.empty())ImGui::TextWrapped(\"%s\",paletteStatus.c_str());\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::SeparatorText(\"Texture brush\");\n            auto* textures=CTerrain::GetTextureSet();\n            static int textureIndex=1;\n            const int count=textures?static_cast<int>((std::min)(textures->GetTextureCount(),256ul)):0;\n            if(count>1){\n                textureIndex=(std::max)(1,(std::min)(count-1,textureIndex));\n                if(ImGui::BeginCombo(\"Texture\",textures->GetTexture(textureIndex).stFilename.c_str())){\n                    for(int i=1;i<count;++i){ImGui::PushID(i);\n                        if(ImGui::Selectable(textures->GetTexture(i).stFilename.c_str(),i==textureIndex))textureIndex=i;\n                        ImGui::PopID();}\n                    ImGui::EndCombo();\n                }\n                static bool blankOnly=false;\n                ImGui::Checkbox(\"Only blank tiles\",&blankOnly);\n                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex|(blankOnly?512:0));\n                ImGui::SameLine();if(ImGui::Button(\"Erase texture\"))post(PaintTexture,textureIndex|256);\n            }else ImGui::TextDisabled(\"No terrain textures\");",
    "new": "            texturePalette(map,scene);",
    "mixedOld": "            ImGui::SeparatorText(\"Texture brush\");\n            auto* textures=CTerrain::GetTextureSet();\n            static int textureIndex=1;\n            const int count=textures?static_cast<int>((std::min)(textures->GetTextureCount(),256ul)):0;\n            if(count>1){\n                textureIndex=(std::max)(1,(std::min)(count-1,textureIndex));\n                if(ImGui::BeginCombo(\"Texture\",textures->GetTexture(textureIndex).stFilename.c_str())){\n                    for(int i=1;i<count;++i){ImGui::PushID(i);\n                        if(AmphyEditorDiagUI::Selectable(textures->GetTexture(i).stFilename.c_str(),i==textureIndex))textureIndex=i;\n                        ImGui::PopID();}\n                    ImGui::EndCombo();\n                }\n                static bool blankOnly=false;\n                ImGui::Checkbox(\"Only blank tiles\",&blankOnly);\n                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex|(blankOnly?512:0));\n                ImGui::SameLine();if(AmphyEditorDiagUI::Button(\"Erase texture\"))post(PaintTexture,textureIndex|256);\n            }else ImGui::TextDisabled(\"No terrain textures\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeTexturePaletteRequest(TexturePaletteRequest& request){\n    if(!palettePending)return false;\n    request=pendingPalette;pendingPalette=TexturePaletteRequest{};palettePending=false;return true;\n}\nvoid SetTexturePaletteStatus(const char* status){paletteStatus=status?status:\"\";}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    texturePending=false;pendingTexture=TerrainTextureRequest{};textureDraft=TerrainTextureRequest{};textureStatus.clear();",
    "new": "    texturePending=false;pendingTexture=TerrainTextureRequest{};textureDraft=TerrainTextureRequest{};textureStatus.clear();\n    palettePending=false;pendingPalette=TexturePaletteRequest{};paletteMap.clear();paletteSet.clear();paletteNames.clear();paletteSelected.fill(false);paletteStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case PaintTexture: {",
    "new": "        case PaintTexturePalette:{\n            TexturePaletteRequest r;\n            if(!TakeTexturePaletteRequest(r))return;\n            auto* set=CTerrain::GetTextureSet();\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||!set||!outdoor||\n                doc->GetActiveMode()!=ID_VIEW_MAP||r.generation!=map->GetCollisionOverlayGeneration()||\n                r.mapName!=outdoor->GetName()||r.setName!=set->GetFileName()||r.count!=set->GetTextureCount()||\n                r.count<2||r.count>256||r.indices.empty()||r.indices.size()>255||\n                r.indices.size()!=r.filenames.size()){\n                SetTexturePaletteStatus(\"Brush selection expired. Select textures again.\");return;\n            }\n            // Validate every index and its original resource before changing editing mode.\n            unsigned previous=0;\n            for(size_t i=0;i<r.indices.size();++i){\n                const unsigned index=r.indices[i];\n                if(index<=previous||index>=r.count||r.filenames[i]!=set->GetTexture(index).stFilename){\n                    SetTexturePaletteStatus(\"Texture set changed or invalid index.\");return;\n                }\n                previous=index;\n            }\n            if(!modernBrushMode(false,false,true,false)){\n                SetTexturePaletteStatus(\"Texture brush unavailable.\");return;\n            }\n            map->SetTextureBrushVector(r.indices);map->SetEraseTexture(r.erase);\n            map->SetDrawOnlyOnBlankTile(!r.erase&&r.blankOnly);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_ERASER,r.erase?BST_CHECKED:BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_DRAW_ON_BLANK_TILE_ONLY,!r.erase&&r.blankOnly?BST_CHECKED:BST_UNCHECKED);\n            SetTexturePaletteStatus(r.erase?\"Selected texture eraser armed.\":\"Texture palette armed.\");\n            return;\n        }\n        case PaintTexture: {"
  }
];
function palettePatch(source,e){
    if(!e.mixedOld)return patchText(source,e);
    const matches=new Map();
    const normalize=s=>s.replace(/\r\n/g,'\n');
    const before=normalize(source);
    for(const old of [e.old,e.mixedOld]){
        for(const candidate of [old,old.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(')]){
            let index=before.indexOf(candidate);
            while(index!==-1){
                matches.set(index,{...e,old:candidate});
                index=before.indexOf(candidate,index+candidate.length);
            }
        }
    }
    if(matches.size>1)throw Error('Missing/ambiguous palette anchor: multiple variants');
    if(matches.size===1)return patchText(source,[...matches.values()][0]);
    return patchText(source,e);
}
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=palettePatch(result[e.path],e);}return result;}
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
        throw Error('Usage: node tools/install-imgui-texture-palette.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-texture-palette-backup-'))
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
    if(!sources['MainFrm.cpp'].includes('case EditTerrainTexture:')||
        !sources['ModernUI/ModernUI.cpp'].includes('terrainTextureTools(map,scene);')||
        !sources['MainFrm.cpp'].includes('auto modernBrushMode='))
        throw Error('Install W9 ImGui textures and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui texture palette already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-texture-palette-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui texture palette installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
