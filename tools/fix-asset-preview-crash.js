// GPL-3.0. Install after accepted transform gizmo milestone.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-asset-preview-crash.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "#include <filesystem>",
    "neu": "#include <filesystem>\n#include <fstream>\n#include <memory>"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "inline void LoadMesh(){",
    "neu": "// CGraphicThing releases rigid vertex/index file sections after GPU upload.\n // Never reuse its Granny pointers for a CPU preview.\nstruct PreviewPositionVertex { float Position[3]; };\nstatic_assert(sizeof(PreviewPositionVertex)==3*sizeof(float));\ninline granny_data_type_definition PreviewPositionType[]={\n    {GrannyReal32Member,GrannyVertexPositionName,nullptr,3},\n    {GrannyEndMember}\n};\ninline bool automaticMeshPreview=false,previewCopyFault=false;\n// Only the raw SDK copies are guarded. No C++ objects needing unwinding\n// in this function; do not suppress heap corruption or other exceptions.\n__declspec(noinline) inline bool CopyPreviewGeometry(const granny_mesh* raw,PreviewPositionVertex* vertices,unsigned int* indices){\n    __try{\n        AmphyEditorDiag::Phase(\"asset preview fresh GrannyCopyMeshVertices\");\n        GrannyCopyMeshVertices(raw,PreviewPositionType,vertices);\n        AmphyEditorDiag::Phase(\"asset preview fresh GrannyCopyMeshIndices\");\n        GrannyCopyMeshIndices(raw,sizeof(unsigned int),indices);\n        return true;\n    }__except(GetExceptionCode()==EXCEPTION_ACCESS_VIOLATION?EXCEPTION_EXECUTE_HANDLER:EXCEPTION_CONTINUE_SEARCH){\n        return false;\n    }\n}\ninline void ResetMeshPreview(){\n    triangles.clear();radius=1;center=D3DXVECTOR3(0,0,0);\n    meshStatus=previewCopyFault?\"GR2 preview disabled after SDK access violation. Restart editor before retrying.\":\n        \"Model preview not loaded. Click Load model preview.\";\n}\ninline void LoadMesh(){"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        auto& rm=CResourceManager::Instance();\n        const auto file=model.string();\n        if(!rm.IsFileExist(file.c_str()))return;\n        AmphyEditorDiag::Phase(\"asset preview resource lookup\");\n        auto* res=rm.GetResourcePointer(file.c_str());\n        if(!res||!res->IsType(CGraphicThing::Type()))return;\n        CGraphicThing::TRef ref;\n        AmphyEditorDiag::Phase(\"asset preview reference\");\n        auto* thing=static_cast<CGraphicThing*>(res);ref.SetPointer(thing);\n        AmphyEditorDiag::Log(\"ASSET\",\"Preview models=%d\",thing->GetModelCount());\n        constexpr size_t limit=12000;\n        D3DXVECTOR3 lo(1e30f,1e30f,1e30f),hi(-1e30f,-1e30f,-1e30f);\n        bool sampled=false;\n        for(int i=0;i<thing->GetModelCount()&&triangles.size()<limit;++i){\n            auto* m=thing->GetModelPointer(i);if(!m)continue;\n            for(int j=0;j<m->GetMeshCount()&&triangles.size()<limit;++j){\n                auto* mesh=m->GetMeshPointer(j);if(!mesh)continue;\n                const auto* raw=mesh->GetGrannyMeshPointer();if(!raw)continue;\n                AmphyEditorDiag::Phase(\"asset preview mesh counts\");\n                const int nv=GrannyGetMeshVertexCount(raw),ni=GrannyGetMeshIndexCount(raw);\n                AmphyEditorDiag::Log(\"ASSET\",\"Preview mesh model=%d mesh=%d vertices=%d indices=%d\",i,j,nv,ni);\n                if(nv<=0||ni<3||nv>1000000||ni>3000000){sampled=true;continue;}\n                std::vector<granny_pnt3322_vertex> vertices(static_cast<size_t>(nv));\n                std::vector<unsigned int> indices(static_cast<size_t>(ni));\n                AmphyEditorDiag::Phase(\"asset preview GrannyCopyMeshVertices\");\n                GrannyCopyMeshVertices(raw,GrannyPNT3322VertexType,vertices.data());\n                AmphyEditorDiag::Phase(\"asset preview GrannyCopyMeshIndices\");\n                GrannyCopyMeshIndices(raw,sizeof(unsigned int),indices.data());\n",
    "neu": "        if(previewCopyFault){ResetMeshPreview();return;}\n        AmphyEditorDiag::Phase(\"asset preview independent file read\");\n        std::ifstream input(model,std::ios::binary|std::ios::ate);\n        if(!input)throw std::runtime_error(\"Cannot open GR2 preview file\");\n        const auto size=input.tellg();\n        if(size<=0||size>64*1024*1024)throw std::runtime_error(\"GR2 preview file exceeds 64 MiB limit or is empty\");\n        std::vector<unsigned char> bytes(static_cast<size_t>(size));\n        input.seekg(0);\n        if(!input.read(reinterpret_cast<char*>(bytes.data()),static_cast<std::streamsize>(size)))\n            throw std::runtime_error(\"Cannot read GR2 preview file\");\n        AmphyEditorDiag::Phase(\"asset preview independent Granny decode\");\n        auto* decoded=GrannyReadEntireFileFromMemory(static_cast<granny_int32x>(bytes.size()),bytes.data());\n        if(!decoded)throw std::runtime_error(\"Granny could not decode preview file\");\n        std::unique_ptr<granny_file,decltype(&GrannyFreeFile)> file(decoded,&GrannyFreeFile);\n        const auto* info=GrannyGetFileInfo(file.get());\n        if(!info||!info->Models||info->ModelCount<1||info->ModelCount>256)\n            throw std::runtime_error(\"Invalid GR2 preview model list\");\n        AmphyEditorDiag::Log(\"ASSET\",\"Preview independent file models=%d\",info->ModelCount);\n        constexpr size_t limit=12000;\n        constexpr size_t vertexBudget=1000000,indexBudget=3000000;\n        size_t usedVertices=0,usedIndices=0;\n        D3DXVECTOR3 lo(1e30f,1e30f,1e30f),hi(-1e30f,-1e30f,-1e30f);\n        bool sampled=false;\n        for(int i=0;i<info->ModelCount&&triangles.size()<limit;++i){\n            const auto* m=info->Models[i];\n            if(!m||m->MeshBindingCount<0||m->MeshBindingCount>4096||\n               (m->MeshBindingCount&&!m->MeshBindings))throw std::runtime_error(\"Invalid GR2 preview mesh list\");\n            for(int j=0;j<m->MeshBindingCount&&triangles.size()<limit;++j){\n                const auto* raw=m->MeshBindings[j].Mesh;if(!raw)continue;\n                AmphyEditorDiag::Phase(\"asset preview fresh mesh counts\");\n                const int nv=GrannyGetMeshVertexCount(raw),ni=GrannyGetMeshIndexCount(raw);\n                AmphyEditorDiag::Log(\"ASSET\",\"Preview fresh mesh model=%d mesh=%d vertices=%d indices=%d\",i,j,nv,ni);\n                if(nv<=0||ni<3||ni%3||size_t(nv)>vertexBudget-usedVertices||\n                   size_t(ni)>indexBudget-usedIndices){sampled=true;continue;}\n                usedVertices+=static_cast<size_t>(nv);usedIndices+=static_cast<size_t>(ni);\n                std::vector<PreviewPositionVertex> vertices(static_cast<size_t>(nv));\n                std::vector<unsigned int> indices(static_cast<size_t>(ni));\n                if(!CopyPreviewGeometry(raw,vertices.data(),indices.data())){\n                    previewCopyFault=true;automaticMeshPreview=false;\n                    AmphyEditorDiag::Log(\"ASSET\",\"Preview SDK access violation; disabling preview for this session\");\n                    throw std::runtime_error(\"GR2 preview copy failed. Preview disabled for this session; restart before retrying.\");\n                }\n"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "meshStatus=sampled?\"Sampled raw GR2 mesh (untextured)\":\"Raw GR2 mesh (untextured)\";",
    "neu": "meshStatus=sampled?\"Sampled independent raw GR2 mesh (untextured)\":\"Independent raw GR2 mesh (untextured)\";"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    LoadMesh();\n}\ninline void Shutdown()",
    "neu": "    ResetMeshPreview();\n    if(automaticMeshPreview&&!previewCopyFault)LoadMesh();\n}\ninline void Shutdown()"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "            LoadMesh();\n            reloadCRC=crc;reloadModel=model;",
    "neu": "            // Collision generation must not implicitly retry a mesh preview.\n            reloadCRC=crc;reloadModel=model;"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        MeshWidget();",
    "neu": "        ImGui::BeginDisabled(previewCopyFault||type!=\"Building\"||!IsFile(model));\n        AmphyEditorDiagUI::Checkbox(\"Automatic model preview\",&automaticMeshPreview);\n        if(AmphyEditorDiagUI::Button(\"Load model preview\"))LoadMesh();\n        ImGui::EndDisabled();\n        if(!automaticMeshPreview)ImGui::TextWrapped(\"Model preview is optional. Asset placement and collision tools work without it.\");\n        MeshWidget();"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous preview anchor: '+e.p+' '+e.old.slice(0,100));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};

const changes=new Map();
for(const e of edits){
 const file=path.join(base,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);
 // Upgrade the exact previous generated block as well as clean installs.
 if(e.upgradeFrom){
  const escaped=e.upgradeFrom.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
  if(new RegExp(escaped).test(entry.source))
   entry.source=apply(entry.source,{p:e.p,old:e.upgradeFrom,neu:e.neu});
 }
 entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original||!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Asset preview crash fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-preview-crash-backup-'));
const manifest=[];
for(const [file,e] of modified){
 if(!e.original){manifest.push({path:file,created:true});continue;}
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else if(fs.existsSync(file))fs.unlinkSync(file);}throw err;}
console.log('[OK] Asset preview crash fix installed; backup '+backup);
console.log('Rebuild WorldEditor only. Existing physics DLL and compiler unchanged.');
