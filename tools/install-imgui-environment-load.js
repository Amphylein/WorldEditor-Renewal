// GPL-3.0. W9 environment catalogue, load and blend controls.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "        bool ModernExportEnvironmentScript(const std::string& leaf,std::string& status);",
    "new": "        bool ModernExportEnvironmentScript(const std::string& leaf,std::string& status);\n        bool ModernLoadEnvironmentFile(const std::string& filename,std::string& status);\n        bool ModernListEnvironmentFiles(std::vector<std::string>& files,std::string& status) const;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "#include <cctype>",
    "new": "#include <cctype>\n#include <fstream>"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "bool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const",
    "new": "namespace {\nbool ModernEnvironmentFilename(const std::string& name){\n    return name.size()>6&&name.size()<=70&&_stricmp(name.c_str()+name.size()-6,\".msenv\")==0&&\n        ModernEnvironmentLeaf(name.substr(0,name.size()-6));\n}\nbool ModernEnvironmentBlend(float v,bool source){\n    return std::isfinite(v)&&v>=1.f&&v<=(source?11.f:10.f)&&std::floor(v)==v;\n}\nbool ModernEnvironmentFileHeader(const std::filesystem::path& path){\n    std::ifstream input(path,std::ios::binary|std::ios::ate);\n    const auto length=input.tellg();\n    if(!input||length<=0||length>1024*1024)return false;\n    input.seekg(0);\n    std::string line;unsigned depth=0;bool header=false,pending=false;\n    while(std::getline(input,line)){\n        if(line.size()>8192||line.find('\\0')!=std::string::npos)return false;\n        const auto first=line.find_first_not_of(\" \\t\\r\");\n        if(first==std::string::npos||line.compare(first,2,\"//\")==0||line[first]=='#')continue;\n        line=line.substr(first,line.find_last_not_of(\" \\t\\r\")-first+1);\n        if(pending&&line!=\"{\")return false;\n        if(line==\"{\"){if(!pending||++depth>16)return false;pending=false;continue;}\n        if(line==\"}\"){if(!depth)return false;--depth;continue;}\n        std::istringstream row(line);std::string key,value,extra;row>>key>>value;\n        if(_stricmp(key.c_str(),\"ScriptType\")==0){\n            if(depth||header||(_stricmp(value.c_str(),\"EnvrionmentData\")&&_stricmp(value.c_str(),\"EnvironmentData\")))return false;\n            header=true;\n        }\n        if(_stricmp(key.c_str(),\"Group\")==0||_stricmp(key.c_str(),\"List\")==0){\n            if(value.empty()||(row>>extra))return false;\n            pending=true;\n        }\n    }\n    return input.eof()&&header&&!pending&&depth==0;\n}\n}\nbool CMapManagerAccessor::ModernListEnvironmentFiles(std::vector<std::string>& files,std::string& status) const\n{\n    files.clear();\n    try{\n        const std::filesystem::path root=L\"D:/ymir work/environment\";\n        if(!ModernEnvironmentDirectory(root.parent_path())||!ModernEnvironmentDirectory(root))\n            throw std::runtime_error(\"Environment folder missing or a reparse point.\");\n        std::error_code ec;\n        std::filesystem::directory_iterator it(root,ec),end;\n        unsigned scanned=0;\n        for(;!ec&&it!=end&&scanned<20000&&files.size()<2000;it.increment(ec),++scanned){\n            const auto leaf=it->path().filename().string();\n            const DWORD flags=::GetFileAttributesW(it->path().c_str());\n            if(flags!=INVALID_FILE_ATTRIBUTES&&!(flags&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT))&&\n                ModernEnvironmentFilename(leaf)&&leaf.rfind(\"amphy-preview-\",0)!=0)files.push_back(leaf);\n        }\n        if(ec)throw std::runtime_error(\"Environment catalogue failed: \"+ec.message());\n        std::sort(files.begin(),files.end());\n        status=std::to_string(files.size())+\" environment files\"+(scanned>=20000||files.size()>=2000?\" (display limit reached).\":\".\");\n        return true;\n    }catch(const std::exception& e){files.clear();status=e.what();return false;}\n}\nbool CMapManagerAccessor::ModernLoadEnvironmentFile(const std::string& filename,std::string& status)\n{\n    try{\n        if(!IsMapReady()||!m_pMapAccessor||!ModernEnvironmentFilename(filename))throw std::runtime_error(\"Select a valid MSENV filename.\");\n        const std::filesystem::path root=L\"D:/ymir work/environment\";\n        if(!ModernEnvironmentDirectory(root.parent_path())||!ModernEnvironmentDirectory(root))\n            throw std::runtime_error(\"Environment directory unavailable.\");\n        const auto path=root/filename;\n        const DWORD flags=::GetFileAttributesW(path.c_str());\n        if(flags==INVALID_FILE_ATTRIBUTES||(flags&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT))||!ModernEnvironmentFileHeader(path))\n            throw std::runtime_error(\"File missing, unsupported or malformed MSENV structure.\");\n        TEnvironmentData candidate{};\n        Environment_Init(candidate);\n        const auto nativePath=path.string();\n        if(!LoadEnvironmentData(nativePath.c_str(),&candidate))throw std::runtime_error(\"Native MSENV parser refused the file.\");\n        (void)ModernEnvironmentScriptBytes(candidate);\n        if(!ModernEnvironmentBlend(float(candidate.byFilteringAlphaSrc),true)||\n            !ModernEnvironmentBlend(float(candidate.byFilteringAlphaDest),false)||\n            candidate.v3SkyBoxScale.x<=0.f||candidate.v3SkyBoxScale.y<=0.f||candidate.v3SkyBoxScale.z<=0.f||\n            candidate.v2CloudScale.x<=0.f||candidate.v2CloudScale.y<=0.f||\n            (candidate.bFogEnable&&!candidate.bDensityFog&&candidate.m_fFogNearDistance>=candidate.m_fFogFarDistance))\n            throw std::runtime_error(\"Unsupported blend factors, scale or fog distances.\");\n        for(const auto& face:candidate.strSkyBoxFaceFileName)\n            if((candidate.bSkyBoxTextureRenderMode||!face.empty())&&!ModernEnvironmentImage(face))\n                throw std::runtime_error(\"Skybox image missing or unsupported.\");\n        if(!candidate.strCloudTextureFileName.empty()&&!ModernEnvironmentImage(candidate.strCloudTextureFileName))\n            throw std::runtime_error(\"Cloud image missing or unsupported.\");\n        if((candidate.bLensFlareEnable&&candidate.bMainFlareEnable)||!candidate.strMainFlareTextureFileName.empty())\n            if(!ModernEnvironmentImage(candidate.strMainFlareTextureFileName))throw std::runtime_error(\"Main flare image missing or unsupported.\");\n        m_EnvironmentData=std::move(candidate);\n        m_pMapAccessor->SetEnvironmentDataName(filename);\n        RefreshEnvironmentData();\n        m_pMapAccessor->SetTerrainModified();\n        status=\"Loaded and assigned \"+filename+\". Save Map to persist the reference.\";\n        return true;\n    }catch(const std::exception& e){status=std::string(\"Environment load failed: \")+e.what();return false;}\n}\n\nbool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "        case 3:values[0]=d.bFilteringEnable?1.f:0.f;rgba(values+1,d.FilteringColor);break;",
    "new": "        case 3:values[0]=d.bFilteringEnable?1.f:0.f;rgba(values+1,d.FilteringColor);\n            values[5]=float(d.byFilteringAlphaSrc);values[6]=float(d.byFilteringAlphaDest);break;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "            if(!flag(0)||!color(1))return false;\n            d.bFilteringEnable=values[0]!=0.f;rgba(d.FilteringColor,1);break;",
    "new": "            if(!flag(0)||!color(1)||!ModernEnvironmentBlend(values[5],true)||!ModernEnvironmentBlend(values[6],false))return false;\n            d.bFilteringEnable=values[0]!=0.f;rgba(d.FilteringColor,1);\n            d.byFilteringAlphaSrc=static_cast<BYTE>(values[5]);d.byFilteringAlphaDest=static_cast<BYTE>(values[6]);break;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "            if(!ModernEnvironmentImage(paths[i]))return false;",
    "new": "            if(!paths[i].empty()&&!ModernEnvironmentImage(paths[i]))return false;\n            if(i==7&&paths[i].empty()&&d.bLensFlareEnable&&d.bMainFlareEnable)return false;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "            // Legacy renderer skips empty names rather than clearing them.\n            // Do not let the data and live render state disagree.",
    "new": "            // Empty paths clear sky/cloud assignments; enabled main flare still needs an image."
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentGradientStatus(const char* status,bool refresh=false);",
    "new": "void SetEnvironmentGradientStatus(const char* status,bool refresh=false);\ninline constexpr Command ManageEnvironmentScript=static_cast<Command>(0x5a0b);\nstruct EnvironmentLoadRequest {\n    unsigned long long generation=0;\n    std::string mapName,environmentName,filename;\n    bool browse=false;\n};\nbool TakeEnvironmentLoadRequest(EnvironmentLoadRequest& request);\nvoid SetEnvironmentLoadResult(const std::vector<std::string>& files,const std::string& status,bool loaded);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){",
    "new": "EnvironmentLoadRequest pendingEnvironmentLoad;\nbool environmentLoadPending=false,environmentLoadConfirmed=false,environmentCatalogueReady=false;\nstd::vector<std::string> environmentCatalogue;\nstd::string environmentLoadStatus,environmentLoadSelection;\nvoid environmentLoadPanel(unsigned long long generation,const std::string& name,const std::string& file,bool disabled){\n    if(!ImGui::CollapsingHeader(\"Load existing environment\"))return;\n    auto queue=[&](bool browse){\n        pendingEnvironmentLoad={generation,name,file,environmentLoadSelection,browse};\n        environmentLoadPending=true;environmentLoadConfirmed=false;\n        if(!host||!::PostMessageW(host,CommandMessage,ManageEnvironmentScript,0)){\n            environmentLoadPending=false;environmentLoadStatus=\"Could not queue environment operation.\";\n        }\n    };\n    if(!environmentCatalogueReady&&!environmentLoadPending&&!disabled){environmentCatalogueReady=true;queue(true);}\n    ImGui::BeginDisabled(disabled||environmentLoadPending);\n    if(ImGui::Button(\"Refresh MSENV list\"))queue(true);\n    if(ImGui::BeginCombo(\"Environment file\",environmentLoadSelection.empty()?\"Select existing file\":environmentLoadSelection.c_str())){\n        ImGuiListClipper clip;clip.Begin(static_cast<int>(environmentCatalogue.size()));\n        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i){\n            const auto& item=environmentCatalogue[static_cast<size_t>(i)];\n            if(ImGui::Selectable(item.c_str(),item==environmentLoadSelection)){\n                environmentLoadSelection=item;environmentLoadConfirmed=false;\n            }\n        }\n        ImGui::EndCombo();\n    }\n    ImGui::TextWrapped(\"Loading replaces current environment previews and drafts. Existing MSENV files are not changed.\");\n    ImGui::Checkbox(\"Discard current environment changes\",&environmentLoadConfirmed);\n    ImGui::BeginDisabled(!environmentLoadConfirmed||environmentLoadSelection.empty());\n    if(ImGui::Button(\"Load and assign environment\"))queue(false);\n    ImGui::EndDisabled();ImGui::EndDisabled();\n    if(!environmentLoadStatus.empty())ImGui::TextWrapped(\"%s\",environmentLoadStatus.c_str());\n}\nvoid environmentBlendCombo(const char* label,float& value,bool source){\n    const char* names[]={\"Zero\",\"One\",\"Source color\",\"Inverse source color\",\"Source alpha\",\"Inverse source alpha\",\n        \"Destination alpha\",\"Inverse destination alpha\",\"Destination color\",\"Inverse destination color\",\"Source alpha saturation\"};\n    const unsigned count=source?11u:10u;\n    const bool valid=std::isfinite(value)&&value>=1.f&&value<=float(count)&&std::floor(value)==value;\n    if(ImGui::BeginCombo(label,valid?names[static_cast<unsigned>(value)-1]:\"Unsupported legacy factor\")){\n        for(unsigned i=0;i<count;++i)if(ImGui::Selectable(names[i],value==float(i+1)))value=float(i+1);\n        ImGui::EndCombo();\n    }\n}\nvoid environmentEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        const bool disabled=!inMap||scene->PlaytestPreparing()||environmentPending||environmentTexturesPending||environmentGradientPending||environmentExportPending;",
    "new": "        const bool disabled=!inMap||scene->PlaytestPreparing()||environmentPending||environmentTexturesPending||environmentGradientPending||environmentExportPending||environmentLoadPending;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                    case 3:check(\"Enabled\",0);color(\"Filter RGBA\",1);ImGui::TextDisabled(\"Existing blend factors are preserved.\");break;",
    "new": "                    case 3:check(\"Enabled\",0);color(\"Filter RGBA\",1);\n                        environmentBlendCombo(\"Source blend\",v[5],true);environmentBlendCombo(\"Destination blend\",v[6],false);break;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Loading a different environment is still pending.\");",
    "new": "        environmentLoadPanel(generation,name,file,disabled);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    ImGui::TextWrapped(\"Paste existing image resource paths. To switch to a textured sky, assign all six faces first. Emptying a texture is not supported by the renderer.\");",
    "new": "    ImGui::TextWrapped(\"Paste existing image paths. Textured sky requires all six faces. Cloud texture can be cleared; disable main flare before clearing its texture.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEnvironmentLoadRequest(EnvironmentLoadRequest& request){\n    if(!environmentLoadPending)return false;\n    request=pendingEnvironmentLoad;pendingEnvironmentLoad={};environmentLoadPending=false;return true;\n}\nvoid SetEnvironmentLoadResult(const std::vector<std::string>& files,const std::string& status,bool loaded){\n    environmentCatalogue=files;environmentLoadStatus=status;\n    if(loaded){environmentReload=true;environmentTexturesReload=true;environmentGradientReload=true;}\n    if(std::find(files.begin(),files.end(),environmentLoadSelection)==files.end())environmentLoadSelection.clear();\n}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    environmentRefreshGroup=-1;environmentLastGroup=-1;environmentGradientDraft={};pendingEnvironmentGradient={};environmentGradientPending=false;environmentGradientReload=true;environmentGradientValid=false;environmentGradientSelected=0;environmentGradientStatus.clear();",
    "new": "    environmentRefreshGroup=-1;environmentLastGroup=-1;environmentGradientDraft={};pendingEnvironmentGradient={};environmentGradientPending=false;environmentGradientReload=true;environmentGradientValid=false;environmentGradientSelected=0;environmentGradientStatus.clear();\n    pendingEnvironmentLoad={};environmentLoadPending=false;environmentLoadConfirmed=false;environmentCatalogueReady=false;environmentCatalogue.clear();environmentLoadStatus.clear();environmentLoadSelection.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ApplyEnvironmentGradient:{",
    "new": "        case ManageEnvironmentScript:{\n            EnvironmentLoadRequest r;\n            if(!TakeEnvironmentLoadRequest(r))return;\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||!outdoor||\n                r.generation!=map->GetCollisionOverlayGeneration()||r.mapName!=outdoor->GetName()||\n                r.environmentName!=outdoor->GetEnvironmentDataName()){\n                SetEnvironmentLoadResult({},\"Environment operation canceled: map or editor state changed.\",false);return;\n            }\n            std::vector<std::string> files;std::string status;\n            const bool listed=map->ModernListEnvironmentFiles(files,status);\n            bool loaded=false;\n            if(!r.browse&&listed){\n                if(std::find(files.begin(),files.end(),r.filename)==files.end())status=\"Selected file is no longer available.\";\n                else loaded=map->ModernLoadEnvironmentFile(r.filename,status);\n            }\n            SetEnvironmentLoadResult(files,status,loaded);return;\n        }\n        case ApplyEnvironmentGradient:{"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "m_Faces[iFaceIndex].m_strFaceTextureFileName = c_szFileName;\n\tif (m_GraphicImageInstanceMap.end() != itor)",
    "new": "m_Faces[iFaceIndex].m_strFaceTextureFileName = c_szFileName;\n\tif (!*c_szFileName)return;\n\tif (m_GraphicImageInstanceMap.end() != itor)"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "m_FaceCloud.m_strfacename = c_szFileName;\n\tif (m_GraphicImageInstanceMap.end() != itor)",
    "new": "m_FaceCloud.m_strfacename = c_szFileName;\n\tif (!*c_szFileName)return;\n\tif (m_GraphicImageInstanceMap.end() != itor)"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "\t\tif (m_ucVirticalGradientLevelUpper + m_ucVirticalGradientLevelLower <= 0)\n\t\t\treturn;",
    "new": "\t\tif (m_ucVirticalGradientLevelUpper + m_ucVirticalGradientLevelLower <= 0)\n\t\t{\n\t\t\tfor(auto& face:m_Faces)face.m_SkyObjectQuadVector.clear();\n\t\t}\n\t\telse\n\t\t{"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "\t\tm_Faces[5].m_strfacename = \"bottom\";\n\n\t}\n\telse if( m_ucRenderMode == CSkyObject::SKY_RENDER_MODE_TEXTURE )",
    "new": "\t\tm_Faces[5].m_strfacename = \"bottom\";\n\t\t}\n\t}\n\telse if( m_ucRenderMode == CSkyObject::SKY_RENDER_MODE_TEXTURE )"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "\t\t\tconst CGraphicImageInstance * pFaceImageInstance = m_GraphicImageInstanceMap[m_Faces[i].m_strFaceTextureFileName];\n\t\t\tif (!pFaceImageInstance)\n\t\t\t\tbreak;",
    "new": "\t\t\tconst auto found=m_GraphicImageInstanceMap.find(m_Faces[i].m_strFaceTextureFileName);\n\t\t\tif(found==m_GraphicImageInstanceMap.end()||!found->second||found->second->IsEmpty())continue;\n\t\t\tconst CGraphicImageInstance* pFaceImageInstance=found->second;"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "\tCGraphicImageInstance * pCloudGraphicImageInstance = m_GraphicImageInstanceMap[m_FaceCloud.m_strfacename];\n\tif (!pCloudGraphicImageInstance)\n\t\treturn;",
    "new": "\tconst auto found=m_GraphicImageInstanceMap.find(m_FaceCloud.m_strfacename);\n\tif(found==m_GraphicImageInstanceMap.end()||!found->second||found->second->IsEmpty())return;\n\tCGraphicImageInstance* pCloudGraphicImageInstance=found->second;"
  },
  {
    "path": "../GameLib/MapOutdoor.cpp",
    "old": "\t\tif (!mc_pEnvironmentData->strSkyBoxFaceFileName[i].empty())\n\t\t\tm_SkyBox.SetFaceTexture( mc_pEnvironmentData->strSkyBoxFaceFileName[i].c_str(), i );",
    "new": "\t\t// Empty names clear a previously assigned texture.\n\t\tm_SkyBox.SetFaceTexture(mc_pEnvironmentData->strSkyBoxFaceFileName[i].c_str(), i);"
  },
  {
    "path": "../GameLib/MapOutdoor.cpp",
    "old": "\tif (!mc_pEnvironmentData->strCloudTextureFileName.empty())\n\t\tm_SkyBox.SetCloudTexture(mc_pEnvironmentData->strCloudTextureFileName.c_str());",
    "new": "\t// Always update the cloud name, including an empty texture.\n\tm_SkyBox.SetCloudTexture(mc_pEnvironmentData->strCloudTextureFileName.c_str());"
  },
  {
    "path": "../GameLib/MapOutdoor.cpp",
    "old": "\tif (!mc_pEnvironmentData->SkyBoxGradientColorVector.empty())",
    "new": "\tconst unsigned gradientCount=unsigned(mc_pEnvironmentData->bySkyBoxGradientLevelUpper)+unsigned(mc_pEnvironmentData->bySkyBoxGradientLevelLower);\n\tif (!mc_pEnvironmentData->bSkyBoxTextureRenderMode&&gradientCount>0&&gradientCount==mc_pEnvironmentData->SkyBoxGradientColorVector.size())"
  },
  {
    "path": "../GameLib/MapOutdoor.cpp",
    "old": "mc_pEnvironmentData->bMainFlareEnable == 1 ? true : false,",
    "new": "mc_pEnvironmentData->bMainFlareEnable == 1 && !mc_pEnvironmentData->strMainFlareTextureFileName.empty(),"
  },
  {
    "path": "../GameLib/MapUtil.cpp",
    "old": "\t\tconst BYTE byGradientCount = envData.bySkyBoxGradientLevelUpper+envData.bySkyBoxGradientLevelLower;",
    "new": "\t\tconst unsigned byGradientCount = unsigned(envData.bySkyBoxGradientLevelUpper)+unsigned(envData.bySkyBoxGradientLevelLower);\n\t\tif(byGradientCount>255)return false;"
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
        throw Error('Usage: node tools/install-imgui-environment-load.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-environment-load-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('environmentGradientEditor(map,generation,name,file,disabled)')||
        !sources['MainFrm.cpp'].includes('case ApplyEnvironmentGradient:'))
        throw Error('Install W9 ImGui environment gradient and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui environment load already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-environment-load-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui environment load installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
