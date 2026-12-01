// GPL-3.0. W9 terrain texture previews.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void beginTerrainTextureEdit(CMapManagerAccessor* map,unsigned long index){",
    "new": "// Borrow the engine's live DX9 texture for this render only. No texture cache,\n// AddRef, resource loading, or device ownership in the ImGui preview.\nvoid terrainTexturePreview(CTextureSet* set,unsigned long index,float edge){\n    auto* texture=(set&&index>0&&index<set->GetTextureCount())?set->GetTexture(index).pd3dTexture:nullptr;\n    const ImVec2 origin=ImGui::GetCursorScreenPos();\n    ImGui::InvisibleButton(\"##terrainPreview\",ImVec2(edge,edge));\n    if(!ImGui::IsItemVisible())return;\n    auto* draw=ImGui::GetWindowDrawList();\n    const ImVec2 end(origin.x+edge,origin.y+edge);\n    draw->AddRectFilled(origin,end,IM_COL32(29,32,36,255),3.f);\n    D3DSURFACE_DESC desc{};\n    if(texture&&SUCCEEDED(texture->GetLevelDesc(0,&desc))&&desc.Width&&desc.Height){\n        const float scale=edge/static_cast<float>((std::max)(desc.Width,desc.Height));\n        const float width=desc.Width*scale,height=desc.Height*scale;\n        const ImVec2 a(origin.x+(edge-width)*.5f,origin.y+(edge-height)*.5f);\n        const ImVec2 b(a.x+width,a.y+height);\n        // ImGui 1.92 DX9 backend accepts a native LPDIRECT3DTEXTURE9 as ImTextureID.\n        draw->AddImage(static_cast<ImTextureID>(reinterpret_cast<UINT_PTR>(texture)),a,b);\n    }else{\n        draw->AddText(ImVec2(origin.x+5,origin.y+5),IM_COL32(170,170,170,255),\"N/A\");\n    }\n    draw->AddRect(origin,end,IM_COL32(95,99,106,255),3.f);\n}\nvoid beginTerrainTextureEdit(CMapManagerAccessor* map,unsigned long index){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::Checkbox(\"##selected\",&paletteSelected[i]);\n            ImGui::SameLine();\n            ImGui::Text(\"%03lu\",i);ImGui::SameLine();\n            ImGui::TextUnformatted(names[i].c_str());\n            if(ImGui::IsItemHovered())ImGui::SetTooltip(\"%s\",names[i].c_str());",
    "new": "            ImGui::Checkbox(\"##selected\",&paletteSelected[i]);\n            ImGui::SameLine();\n            terrainTexturePreview(set,i,56.f);\n            const bool imageHovered=ImGui::IsItemHovered();\n            if(ImGui::IsItemClicked(ImGuiMouseButton_Left))paletteSelected[i]=!paletteSelected[i];\n            ImGui::SameLine();\n            ImGui::BeginGroup();\n            ImGui::Text(\"%03lu\",i);\n            const auto leaf=names[i].find_last_of(\"/\\\\\");\n            ImGui::TextWrapped(\"%s\",names[i].substr(leaf==std::string::npos?0:leaf+1).c_str());\n            ImGui::EndGroup();\n            if(imageHovered||ImGui::IsItemHovered()){\n                ImGui::BeginTooltip();\n                ImGui::PushID(\"hover\");\n                terrainTexturePreview(set,i,224.f);\n                ImGui::PopID();\n                ImGui::TextUnformatted(names[i].c_str());\n                ImGui::EndTooltip();\n            }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    ImGui::BeginDisabled(selected==0);",
    "new": "    if(selected>0){ImGui::PushID(\"selectedTexture\");terrainTexturePreview(set,static_cast<unsigned long>(selected),144.f);ImGui::PopID();}\n    ImGui::BeginDisabled(selected==0);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        }else ImGui::TextWrapped(\"Index %lu: %s\",d.index,d.originalName.c_str());",
    "new": "        }else {\n            ImGui::TextWrapped(\"Index %lu: %s\",d.index,d.originalName.c_str());\n            if(d.generation==map->GetCollisionOverlayGeneration()&&d.count==count&&\n                d.setName==set->GetFileName()&&map->GetMapOutdoorPtr()&&\n                d.mapName==map->GetMapOutdoorPtr()->GetName()&&d.index<count&&\n                d.originalName==set->GetTexture(d.index).stFilename){\n                ImGui::PushID(\"textureDialog\");terrainTexturePreview(set,d.index,224.f);ImGui::PopID();\n            }else ImGui::TextDisabled(\"Preview unavailable: texture selection expired.\");\n        }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    if(ImGui::BeginChild(\"##texturePalette\",ImVec2(0,180),ImGuiChildFlags_Borders)){",
    "new": "    if(ImGui::BeginChild(\"##texturePalette\",ImVec2(0,300),ImGuiChildFlags_Borders)){"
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
        throw Error('Usage: node tools/install-imgui-texture-preview.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-texture-preview-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('propertyCreationPanel(')||
        !sources['ModernUI/ModernUI.cpp'].includes('texturePalette(map,scene);')||
        !sources['ModernUI/ModernUI.cpp'].includes('terrainTextureTools(map,scene);'))
        throw Error('Install W9 ImGui property creation and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui texture previews already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-texture-preview-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui texture previews installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
