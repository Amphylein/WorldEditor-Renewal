// GPL-3.0. W9 registry-backed asset catalogue after direct map brush commands.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "../GameLib/PropertyManager.h",
    "old": "\tprotected:",
    "new": "        // Editor-only read snapshot traversal. No registry mutation in visitor.\n        // Return false to stop; callers must copy any values they retain.\n        template<class Visitor>\n        void VisitEditorProperties(Visitor&& visitor) const\n        {\n            for(const auto& item:m_PropertyByCRCMap)\n                if(!visitor(item.first,static_cast<const CProperty*>(item.second)))break;\n        }\n\n\tprotected:"
  },
  {
    "path": "MainFrm.cpp",
    "old": "#include \"DataCtrl/MapAccessorTerrain.h\"",
    "new": "#include \"DataCtrl/MapAccessorTerrain.h\"\n#include \"../GameLib/Property.h\"\n#include \"../GameLib/PropertyManager.h\"\n#include <algorithm>\n#include <utility>"
  },
  {
    "path": "MainFrm.cpp",
    "old": "void CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)\n{\n    result.clear();\n    auto* tree=static_cast<CTreeCtrl*>(m_wndMapCtrlBar.m_pageObject.GetDlgItem(IDC_MAP_OBJECT_TREE));\n    if(!tree||!tree->GetSafeHwnd())return;\n    std::vector<HTREEITEM> work;\n    if(auto root=tree->GetRootItem())work.push_back(root);\n    while(!work.empty()&&result.size()<100000) {\n        auto item=work.back();work.pop_back();\n        if(auto next=tree->GetNextSiblingItem(item))work.push_back(next);\n        if(auto child=tree->GetChildItem(item))work.push_back(child);\n        else if(const auto crc=tree->GetItemData(item)) {\n            CString name=tree->GetItemText(item);\n            result.push_back({static_cast<DWORD>(crc),std::string(static_cast<LPCSTR>(name))});\n        }\n    }\n}",
    "new": "void CMainFrame::ModernCollectAssets(std::vector<AmphyUI::Asset>& result)\n{\n    // Enumerate the engine registry, not MFC tree items. Copy values only.\n    // The existing loader still populates the registry at startup.\n    result.clear();\n    CPropertyManager::Instance().VisitEditorProperties([&](DWORD crc,const CProperty* property){\n        if(!crc||!property)return true;\n        const char* filename=property->GetFileName();\n        if(!filename||!*filename)return true;\n        std::string name(filename);\n        const auto dot=name.find_last_of('.');\n        if(dot==std::string::npos)return true;\n        const char* ext=name.c_str()+dot;\n        if(_stricmp(ext,\".prb\")&&_stricmp(ext,\".prt\")&&_stricmp(ext,\".pre\")&&\n            _stricmp(ext,\".pra\")&&_stricmp(ext,\".prd\"))return true;\n        result.push_back({crc,std::move(name)});\n        return result.size()<100000;\n    });\n    std::sort(result.begin(),result.end(),[](const AmphyUI::Asset& a,const AmphyUI::Asset& b){\n        return a.name==b.name?a.crc<b.crc:a.name<b.name;\n    });\n}"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case Properties:\n        case ChooseAsset:{\n            if(!scene||scene->PlaytestPreparing())break;",
    "new": "        case Properties:\n        case ChooseAsset:{\n            if(!scene||scene->PlaytestPreparing())break;\n            if(command==ChooseAsset&&value!=0){\n                if(value<0||static_cast<unsigned long long>(value)>0xffffffffull)break;\n                CProperty* property=nullptr;\n                if(!CPropertyManager::Instance().Get(static_cast<DWORD>(value),&property)||!property){\n                    SetMapFileStatus(\"Property is no longer registered. Refresh asset catalogue.\");return;\n                }\n            }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::InputTextWithHint(\"##asset\",\"Search property name or CRC\",assetSearch,sizeof(assetSearch));",
    "new": "        ImGui::InputTextWithHint(\"##asset\",\"Search property path or CRC\",assetSearch,sizeof(assetSearch));\n        if(assets.size()>=100000)ImGui::TextDisabled(\"Catalogue display limit reached (100000).\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(ImGui::Selectable(a.name.c_str(),AssetPreview::Selected()==a.crc)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ready&&!scene->PlaytestPreparing())post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            }\n            ImGui::PopID();",
    "new": "            if(ImGui::Selectable(a.name.c_str(),AssetPreview::Selected()==a.crc)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ready&&!scene->PlaytestPreparing())post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            }\n            if(ImGui::IsItemHovered()){\n                ImGui::BeginTooltip();\n                ImGui::TextUnformatted(a.name.c_str());\n                ImGui::Text(\"CRC: %lu\",static_cast<unsigned long>(a.crc));\n                ImGui::EndTooltip();\n            }\n            ImGui::PopID();"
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
        throw Error('Usage: node tools/install-imgui-assets.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-assets-backup-'))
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
    if(!sources['MainFrm.cpp'].includes('auto modernBrushMode=')||
        !sources['MainFrm.cpp'].includes('SetMapFileStatus(')||
        !sources['../GameLib/PropertyManager.h'].includes('m_PropertyByCRCMap'))
        throw Error('Install W9 ImGui terrain first and use the expected property registry');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui asset catalogue already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-assets-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui asset catalogue installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
