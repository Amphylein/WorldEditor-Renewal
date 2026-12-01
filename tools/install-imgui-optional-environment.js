// GPL-3.0. W9 optional environment when creating a map.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        if(explicitResources&&(!textureName||!environmentName))\n            throw std::runtime_error(\"Both explicit resource filenames are required.\");",
    "new": "        if(explicitResources&&(!textureName||!*textureName))\n            throw std::runtime_error(\"An explicit texture set is required.\");"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "        if(explicitResources)\n            environment=ValidateExplicitMapResource(\"D:/ymir work/environment\",\"msenv\",environmentName);",
    "new": "        if(explicitResources){\n            if(environmentName&&*environmentName)\n                environment=ValidateExplicitMapResource(\"D:/ymir work/environment\",\"msenv\",environmentName);\n        }"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.cpp",
    "old": "            \"\\nEnvironment\\t\" + environment + \"\\n\");",
    "new": "            \"\\n\" + (environment.empty()?std::string{}:\"Environment\\t\"+environment+\"\\n\"));"
  },
  {
    "path": "DataCtrl/MapAccessorOutdoor.cpp",
    "old": "\tfprintf (File, \"Environment\\t%s\\n\", GetEnvironmentDataName().c_str());",
    "new": "\t// An absent Environment key represents the editor's default lighting.\n\tif (!GetEnvironmentDataName().empty())\n\t\tfprintf (File, \"Environment\\t%s\\n\", GetEnvironmentDataName().c_str());"
  },
  {
    "path": "../GameLib/MapOutdoorLoad.cpp",
    "old": "\tif (stTokenVectorMap.contains(\"environment\"))",
    "new": "\t// Missing optional key must not retain an environment from another map.\n\tm_settings_envDataName.clear();\n\tif (stTokenVectorMap.contains(\"environment\"))"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        chooseNewMapResource(\"Environment\",newMap.environment,newMapEnvironments);",
    "new": "        chooseNewMapResource(\"Environment (optional)\",newMap.environment,newMapEnvironments);\n        ImGui::SameLine();\n        if(ImGui::Button(\"None##newMapEnvironment\"))newMap.environment[0]=0;\n        if(!newMap.environment[0])ImGui::TextDisabled(\"Default lighting, no skybox textures or MSENV required.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(newMapTextures.empty()||newMapEnvironments.empty())\n            ImGui::TextWrapped(\"A valid texture set and environment are required. Check the resource directories.\");",
    "new": "        if(newMapTextures.empty())\n            ImGui::TextWrapped(\"A valid texture set is required. Environment is optional.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "const bool valid=plainMapName(name)&&!reservedLeaf(name)&&newMap.texture[0]&&newMap.environment[0]\n            &&newMap.x>=1",
    "new": "const bool valid=plainMapName(name)&&!reservedLeaf(name)&&newMap.texture[0]\n            &&newMap.x>=1"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        refreshNewMapResources();newMapError.clear();",
    "new": "        newMap.environment[0]=0; // Default to no environment for each new map.\n        refreshNewMapResources();newMapError.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "request.y>256||!request.texture[0]||!request.environment[0])",
    "new": "request.y>256||!request.texture[0])"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextWrapped(\"Environment: %s\",file.c_str());",
    "new": "        ImGui::TextWrapped(\"Environment: %s\",file.empty()?\"None (default lighting)\":file.c_str());"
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
        throw Error('Usage: node tools/install-imgui-optional-environment.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-optional-environment-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('environmentLoadPanel(generation,name,file,disabled)')||
        !sources['MainFrm.cpp'].includes('request.texture,request.environment,&status'))
        throw Error('Install W9 environment load and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui optional environment already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-optional-environment-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui optional environment installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
