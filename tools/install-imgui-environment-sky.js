// GPL-3.0. W9 skybox, clouds, character lighting and texture preview.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "        bool ModernApplyEnvironmentGroup(unsigned group,const float* original,const float* values);",
    "new": "        bool ModernApplyEnvironmentGroup(unsigned group,const float* original,const float* values);\n        bool ModernReadEnvironmentTextures(std::string* paths) const;\n        bool ModernApplyEnvironmentTextures(const std::string* original,const std::string* paths);"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "#include <cmath>",
    "new": "#include <cmath>\n#include \"../../EterLib/GrpImage.h\"\n#include \"../../EterLib/GrpImageInstance.h\"\n#include \"../../EterLib/ResourceManager.h\""
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "bool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const",
    "new": "namespace {\nbool ModernSkyLayoutValid(const TEnvironmentData& d,bool textureMode){\n    const unsigned count=unsigned(d.bySkyBoxGradientLevelUpper)+unsigned(d.bySkyBoxGradientLevelLower);\n    if(count>255||d.SkyBoxGradientColorVector.size()!=count)return false;\n    return textureMode||count>0;\n}\nbool ModernEnvironmentImage(const std::string& path){\n    if(path.empty()||path.size()>=MAX_PATH||path.find('\"')!=std::string::npos||\n        std::any_of(path.begin(),path.end(),[](unsigned char c){return c<32;}))return false;\n    auto& resources=CResourceManager::Instance();\n    if(!resources.IsFileExist(path.c_str()))return false;\n    auto* resource=resources.GetResourcePointer(path.c_str());\n    if(!resource||!resource->IsType(CGraphicImage::Type()))return false;\n    CGraphicImageInstance probe;\n    probe.SetImagePointer(static_cast<CGraphicImage*>(resource));\n    return !probe.IsEmpty()&&probe.GetTexturePointer()&&probe.GetTexturePointer()->GetD3DTexture();\n}\n}\nbool CMapManagerAccessor::ModernReadEnvironmentTextures(std::string* paths) const\n{\n    if(!paths)return false;\n    for(unsigned i=0;i<6;++i)paths[i]=m_EnvironmentData.strSkyBoxFaceFileName[i];\n    paths[6]=m_EnvironmentData.strCloudTextureFileName;\n    paths[7]=m_EnvironmentData.strMainFlareTextureFileName;\n    return true;\n}\nbool CMapManagerAccessor::ModernApplyEnvironmentTextures(const std::string* original,const std::string* paths)\n{\n    if(!IsMapReady()||!m_pMapAccessor||!original||!paths)return false;\n    std::string current[8];\n    ModernReadEnvironmentTextures(current);\n    auto& d=m_EnvironmentData;\n    bool sky=false,flare=false;\n    for(unsigned i=0;i<8;++i){\n        if(current[i]!=original[i])return false;\n        if(paths[i]!=current[i]){\n            // Legacy renderer skips empty names rather than clearing them.\n            // Do not let the data and live render state disagree.\n            if(!ModernEnvironmentImage(paths[i]))return false;\n            if(i<7)sky=true;else flare=true;\n        }\n    }\n    if(sky&&!ModernSkyLayoutValid(d,d.bSkyBoxTextureRenderMode!=0))return false;\n    if(sky&&d.bSkyBoxTextureRenderMode)\n        for(unsigned i=0;i<6;++i)if(!ModernEnvironmentImage(paths[i]))return false;\n    if(!sky&&!flare)return true;\n    for(unsigned i=0;i<6;++i)d.strSkyBoxFaceFileName[i]=paths[i];\n    d.strCloudTextureFileName=paths[6];d.strMainFlareTextureFileName=paths[7];\n    RefreshEnvironmentData();\n    if(sky)RefreshSkyBox();\n    if(flare)RefreshLensFlare();\n    return true;\n}\n\nbool CMapManagerAccessor::ModernReadEnvironmentGroup(unsigned group,float* values) const"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "    if(!values||group>=6)return false;",
    "new": "    if(!values||group>=10)return false;"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "        default:return false;\n    }\n    return true;\n}\n\nbool CMapManagerAccessor::ModernApplyEnvironmentGroup",
    "new": "        case 6:\n            values[0]=d.bSkyBoxTextureRenderMode?1.f:0.f;\n            values[1]=d.v3SkyBoxScale.x;values[2]=d.v3SkyBoxScale.y;values[3]=d.v3SkyBoxScale.z;break;\n        case 7:\n            values[0]=d.v2CloudScale.x;values[1]=d.v2CloudScale.y;values[2]=d.fCloudHeight;\n            values[3]=d.v2CloudTextureScale.x;values[4]=d.v2CloudTextureScale.y;\n            values[5]=d.v2CloudSpeed.x;values[6]=d.v2CloudSpeed.y;break;\n        case 8:rgba(values,d.CloudGradientColor.m_FirstColor);rgba(values+4,d.CloudGradientColor.m_SecondColor);break;\n        case 9:\n            values[0]=d.bDirLightsEnable[ENV_DIRLIGHT_CHARACTER]?1.f:0.f;\n            rgba(values+4,d.DirLights[ENV_DIRLIGHT_CHARACTER].Diffuse);\n            rgba(values+8,d.DirLights[ENV_DIRLIGHT_CHARACTER].Ambient);break;\n        default:return false;\n    }\n    return true;\n}\n\nbool CMapManagerAccessor::ModernApplyEnvironmentGroup"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "        default:return false;\n    }\n    RefreshEnvironmentData();\n    if(group==5)RefreshLensFlare();",
    "new": "        case 6:\n            if(!flag(0)||!range(1,1.f,100000000.f)||!range(2,1.f,100000000.f)||!range(3,1.f,100000000.f)||\n                !ModernSkyLayoutValid(d,values[0]!=0.f))return false;\n            if(values[0]!=0.f)for(const auto& path:d.strSkyBoxFaceFileName)if(!ModernEnvironmentImage(path))return false;\n            d.bSkyBoxTextureRenderMode=values[0]!=0.f;\n            d.v3SkyBoxScale=D3DXVECTOR3(values[1],values[2],values[3]);break;\n        case 7:\n            if(!ModernSkyLayoutValid(d,d.bSkyBoxTextureRenderMode!=0)||\n                !range(0,1.f,100000000.f)||!range(1,1.f,100000000.f)||!range(2,-100000000.f,100000000.f)||\n                !range(3,.001f,1024.f)||!range(4,.001f,1024.f)||!range(5,-1.f,1.f)||!range(6,-1.f,1.f))return false;\n            d.v2CloudScale=D3DXVECTOR2(values[0],values[1]);d.fCloudHeight=values[2];\n            d.v2CloudTextureScale=D3DXVECTOR2(values[3],values[4]);d.v2CloudSpeed=D3DXVECTOR2(values[5],values[6]);break;\n        case 8:\n            if(!ModernSkyLayoutValid(d,d.bSkyBoxTextureRenderMode!=0)||!color(0)||!color(4))return false;\n            rgba(d.CloudGradientColor.m_FirstColor,0);rgba(d.CloudGradientColor.m_SecondColor,4);break;\n        case 9:\n            if(!flag(0)||!color(4)||!color(8))return false;\n            d.bDirLightsEnable[ENV_DIRLIGHT_CHARACTER]=values[0]!=0.f;\n            rgba(d.DirLights[ENV_DIRLIGHT_CHARACTER].Diffuse,4);rgba(d.DirLights[ENV_DIRLIGHT_CHARACTER].Ambient,8);break;\n        default:return false;\n    }\n    RefreshEnvironmentData();\n    if(group==5)RefreshLensFlare();\n    if(group>=6&&group<=8)RefreshSkyBox();"
  },
  {
    "path": "DataCtrl/MapManagerEnvironment.cpp",
    "old": "                light.Direction.x=values[1]*inv;light.Direction.y=values[2]*inv;light.Direction.z=values[3]*inv;",
    "new": "                light.Direction.x=values[1]*inv;light.Direction.y=values[2]*inv;light.Direction.z=values[3]*inv;\n                d.DirLights[ENV_DIRLIGHT_CHARACTER].Direction=light.Direction;"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "if (m_GraphicImageInstanceMap.end() != itor)\n\t\treturn;\n\n\tm_Faces[iFaceIndex].m_strFaceTextureFileName = c_szFileName;",
    "new": "m_Faces[iFaceIndex].m_strFaceTextureFileName = c_szFileName;\n\tif (m_GraphicImageInstanceMap.end() != itor)\n\t\treturn;"
  },
  {
    "path": "../EterLib/SkyBox.cpp",
    "old": "if (m_GraphicImageInstanceMap.end() != itor)\n\t\treturn;\n\n\tm_FaceCloud.m_strfacename = c_szFileName;",
    "new": "m_FaceCloud.m_strfacename = c_szFileName;\n\tif (m_GraphicImageInstanceMap.end() != itor)\n\t\treturn;"
  },
  {
    "path": "ModernUI/ModernUI.h",
    "old": "void SetEnvironmentPreviewStatus(const char* status);",
    "new": "void SetEnvironmentPreviewStatus(const char* status);\ninline constexpr Command ApplyEnvironmentTextures=static_cast<Command>(0x5a08);\nstruct EnvironmentTextureRequest {\n    unsigned long long generation=0;\n    std::string mapName,environmentName;\n    std::array<std::string,8> original{},values{};\n};\nbool TakeEnvironmentTextureRequest(EnvironmentTextureRequest& request);\nvoid SetEnvironmentTextureStatus(const char* status);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "std::array<EnvironmentPreviewRequest,6> environmentDrafts{};",
    "new": "std::array<EnvironmentPreviewRequest,10> environmentDrafts{};\nEnvironmentTextureRequest textureEnvironmentDraft,pendingEnvironmentTextures;\nbool environmentTexturesPending=false,environmentTexturesReload=true;\nstd::array<std::array<char,MAX_PATH>,8> environmentTexturePaths{};\nstd::string environmentTexturesStatus;\nvoid environmentTextureEditor(CMapManagerAccessor* map,unsigned long long generation,const std::string& name,const std::string& file,bool disabled){\n    auto& d=textureEnvironmentDraft;\n    if(environmentTexturesReload||d.generation!=generation||d.mapName!=name||d.environmentName!=file){\n        d=EnvironmentTextureRequest{};d.generation=generation;d.mapName=name;d.environmentName=file;\n        if(map->ModernReadEnvironmentTextures(d.original.data())){\n            d.values=d.original;\n            for(unsigned i=0;i<8;++i){\n                environmentTexturePaths[i].fill(0);\n                if(d.original[i].size()<MAX_PATH)strcpy_s(environmentTexturePaths[i].data(),MAX_PATH,d.original[i].c_str());\n            }\n        }\n        environmentTexturesReload=false;\n    }\n    if(!ImGui::CollapsingHeader(\"Sky / cloud / flare textures\"))return;\n    const char* labels[]={\"Front\",\"Back\",\"Left\",\"Right\",\"Top\",\"Bottom\",\"Cloud texture\",\"Main flare texture\"};\n    for(unsigned i=0;i<8;++i){\n        ImGui::PushID(static_cast<int>(i));\n        if(d.original[i].size()>=MAX_PATH)ImGui::TextDisabled(\"%s: path too long to edit\",labels[i]);\n        else if(ImGui::InputText(labels[i],environmentTexturePaths[i].data(),MAX_PATH))d.values[i]=environmentTexturePaths[i].data();\n        ImGui::PopID();\n    }\n    std::array<std::string,8> current{};\n    const bool same=map->ModernReadEnvironmentTextures(current.data())&&current==d.original;\n    ImGui::TextWrapped(\"Paste existing image resource paths. To switch to a textured sky, assign all six faces first. Emptying a texture is not supported by the renderer.\");\n    ImGui::BeginDisabled(disabled||environmentTexturesPending||!same||d.values==d.original);\n    if(ImGui::Button(\"Apply texture preview\")){\n        pendingEnvironmentTextures=d;environmentTexturesPending=true;\n        if(!host||!::PostMessageW(host,CommandMessage,ApplyEnvironmentTextures,0)){\n            environmentTexturesPending=false;environmentTexturesStatus=\"Could not queue texture preview.\";\n        }\n    }\n    ImGui::EndDisabled();\n    ImGui::SameLine();\n    if(ImGui::Button(\"Reload texture paths\"))environmentTexturesReload=true;\n    if(!same)ImGui::TextDisabled(\"Scene changed. Reload paths.\");\n    if(!environmentTexturesStatus.empty())ImGui::TextWrapped(\"%s\",environmentTexturesStatus.c_str());\n}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        const char* labels[]={\"Background light\",\"Material\",\"Fog\",\"Color filter\",\"Wind\",\"Lens flare\"};",
    "new": "        const char* labels[]={\"Background light\",\"Material\",\"Fog\",\"Color filter\",\"Wind\",\"Lens flare\",\"Skybox\",\"Cloud movement\",\"Cloud colors\",\"Character light\"};"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                        ImGui::TextDisabled(\"Existing flare texture is preserved.\");break;\n                }",
    "new": "                        ImGui::TextDisabled(\"Existing flare texture is preserved.\");break;\n                    case 6:\n                        check(\"Textured skybox\",0);\n                        ImGui::DragFloat3(\"Sky scale (cm)\",v+1,100.f,1.f,100000000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n                        ImGui::TextDisabled(\"Existing sky gradient layout is preserved.\");break;\n                    case 7:\n                        ImGui::DragFloat2(\"Cloud scale (cm)\",v,100.f,1.f,100000000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n                        ImGui::DragFloat(\"Cloud height (cm)\",v+2,100.f,-100000000.f,100000000.f,\"%.1f\",ImGuiSliderFlags_AlwaysClamp);\n                        ImGui::DragFloat2(\"Cloud tiling\",v+3,.05f,.001f,1024.f,\"%.3f\",ImGuiSliderFlags_AlwaysClamp);\n                        ImGui::DragFloat2(\"Cloud scroll speed\",v+5,.0001f,-1.f,1.f,\"%.5f\",ImGuiSliderFlags_AlwaysClamp);break;\n                    case 8:color(\"Cloud first color\",0);color(\"Cloud second color\",4);break;\n                    case 9:check(\"Enabled\",0);color(\"Diffuse\",4);color(\"Ambient\",8);ImGui::TextDisabled(\"Shares the background light direction in MSENV.\");break;\n                }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        environmentReload=false;\n        ImGui::EndDisabled();",
    "new": "        environmentReload=false;\n        environmentTextureEditor(map,generation,name,file,disabled);\n        ImGui::EndDisabled();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::TextDisabled(\"Skybox, cloud textures and script save/load are separate migration stages.\");",
    "new": "        ImGui::TextDisabled(\"Sky gradient stops and script save/load are separate migration stages.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "bool Enabled() {",
    "new": "bool TakeEnvironmentTextureRequest(EnvironmentTextureRequest& request){\n    if(!environmentTexturesPending)return false;\n    request=pendingEnvironmentTextures;pendingEnvironmentTextures=EnvironmentTextureRequest{};environmentTexturesPending=false;return true;\n}\nvoid SetEnvironmentTextureStatus(const char* status){environmentTexturesStatus=status?status:\"\";environmentTexturesReload=true;}\nbool Enabled() {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    environmentOpen=false;environmentFocus=false;environmentPending=false;environmentReload=true;pendingEnvironment=EnvironmentPreviewRequest{};environmentDrafts={};environmentStatus.clear();",
    "new": "    environmentOpen=false;environmentFocus=false;environmentPending=false;environmentReload=true;pendingEnvironment=EnvironmentPreviewRequest{};environmentDrafts={};environmentStatus.clear();\n    environmentTexturesPending=false;environmentTexturesReload=true;textureEnvironmentDraft={};pendingEnvironmentTextures={};environmentTexturePaths={};environmentTexturesStatus.clear();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ApplyEnvironmentPreview:{",
    "new": "        case ApplyEnvironmentTextures:{\n            EnvironmentTextureRequest r;\n            if(!TakeEnvironmentTextureRequest(r))return;\n            auto* outdoor=ready?map->GetMapOutdoorPtr():nullptr;\n            if(!ready||!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||!outdoor||\n                r.generation!=map->GetCollisionOverlayGeneration()||r.mapName!=outdoor->GetName()||\n                r.environmentName!=outdoor->GetEnvironmentDataName()){\n                SetEnvironmentTextureStatus(\"Texture preview expired: map or editor state changed.\");return;\n            }\n            const bool ok=map->ModernApplyEnvironmentTextures(r.original.data(),r.values.data());\n            SetEnvironmentTextureStatus(ok?\"Environment textures updated (not saved).\":\"Preview refused: missing image, invalid sky layout or stale state.\");\n            return;\n        }\n        case ApplyEnvironmentPreview:{"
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
        throw Error('Usage: node tools/install-imgui-environment-sky.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-environment-sky-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('environmentEditor(map,scene,inMap);')||
        !sources['MainFrm.cpp'].includes('case ApplyEnvironmentPreview:'))
        throw Error('Install W9 ImGui environment preview and previous stages first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui environment sky already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-environment-sky-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui environment sky installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
