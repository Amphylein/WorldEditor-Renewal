// GPL-3.0. Install after W9 height range (f367827).
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-transform-gizmo.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool ModernMarquee(RECT& out) const;",
    "neu": "        bool ModernMarquee(RECT& out) const;\n        bool ModernGizmoView(CPoint& center,CPoint (&tips)[3],bool (&visible)[3],\n                            int& active,float& amount,CPoint& preview,bool& previewValid,\n                            bool& rotation,CPoint (&rings)[3][49],bool (&ringVisible)[3][49]);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "#include \"../ModernUI/ModernUI.h\"",
    "neu": "#include \"../ModernUI/ModernUI.h\"\n#include \"../ModernUI/TransformGizmo.h\""
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "bool CSceneMap::ModernMarquee(RECT& out) const{",
    "neu": "bool CSceneMap::ModernGizmoView(CPoint& center,CPoint (&tips)[3],bool (&visible)[3],\n                                int& active,float& amount,CPoint& preview,bool& previewValid,\n                                bool& rotation,CPoint (&rings)[3][49],bool (&ringVisible)[3][49]){\n    if(!m_pMapManagerAccessor)return false;\n    D3DXMATRIX vp;CRect client;AmphyGizmo::Layout l;\n    if(!ModernProjection(vp,client)||\n       !AmphyGizmo::GetLayout(*this,*m_pMapManagerAccessor,vp,client,l,active,amount,preview,previewValid))return false;\n    center=l.center;rotation=l.rotation;\n    for(int i=0;i<3;++i){\n        tips[i]=l.tips[i];visible[i]=l.visible[i];\n        for(int j=0;j<49;++j){ringVisible[i][j]=l.rotation&&l.ringVisible[i][j];if(ringVisible[i][j])rings[i][j]=l.ring[i][j];}\n    }\n    return true;\n}\nbool CSceneMap::ModernMarquee(RECT& out) const{"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    CAreaAccessor* picked=nullptr;int index=-1;\n    const bool forceRect=(flags&MK_SHIFT)!=0;",
    "neu": "    if(!(flags&(MK_SHIFT|MK_CONTROL))){\n        D3DXMATRIX vp;CRect client;\n        if(ModernProjection(vp,client)&&AmphyGizmo::Begin(*this,*m_pMapManagerAccessor,vp,client,point))return;\n    }\n    CAreaAccessor* picked=nullptr;int index=-1;\n    const bool forceRect=(flags&MK_SHIFT)!=0;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::ModernObjectUp(bool select){\n    if(!m_pMapManagerAccessor",
    "neu": "void CSceneMap::ModernObjectUp(bool select){\n    if(AmphyGizmo::Active(*this)){\n        D3DXMATRIX vp;CRect client;\n        if(select&&(!ModernProjection(vp,client)||!AmphyGizmo::CameraMatches(*this,vp,client)))select=false;\n        if(AmphyGizmo::Finish(*this,m_pMapManagerAccessor,select))return;\n    }\n    if(!m_pMapManagerAccessor"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "            if(AmphyUI::Enabled()){\n                m_CursorRenderer.SetCursorPosition(m_vecMouseMapIntersectPosition);",
    "neu": "            if(AmphyUI::Enabled()){\n                if(AmphyGizmo::Update(*this,CPoint(x,y)))break;\n                m_CursorRenderer.SetCursorPosition(m_vecMouseMapIntersectPosition);"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "#include \"ObjectTransforms.h\"",
    "neu": "#include \"ObjectTransforms.h\"\n#include \"TransformGizmo.h\""
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "    ImGui::TextWrapped(\"RMB orbit | LMB place or select | drag object to move | empty-space or Shift+drag box-select | Ctrl+click add | Del delete | Esc clear\");",
    "neu": "    ImGui::TextWrapped(\"RMB orbit | LMB place or select | drag object to move | empty-space or Shift+drag box-select | Ctrl+click add | Del delete | Esc clear\");\n    ImGui::BeginDisabled(!allowed);\n    AmphyEditorDiagUI::Checkbox(\"Transform gizmo\",&AmphyGizmo::enabled);\n    if(ImGui::RadioButton(\"Move\",!AmphyGizmo::rotate))AmphyGizmo::rotate=false;\n    ImGui::SameLine();\n    if(ImGui::RadioButton(\"Rotate\",AmphyGizmo::rotate))AmphyGizmo::rotate=true;\n    AmphyEditorDiagUI::Checkbox(\"Gizmo snap\",&AmphyGizmo::snapping);\n    if(AmphyGizmo::snapping){\n        if(AmphyGizmo::rotate)ImGui::InputFloat(\"Angle snap (deg)\",&AmphyGizmo::gridDegrees,1,15,\"%.0f\");\n        else ImGui::InputFloat(\"Gizmo snap (cm)\",&AmphyGizmo::gridCm,10,100,\"%.1f\");\n    }\n    ImGui::TextWrapped(\"%s\",AmphyGizmo::status);\n    ImGui::TextWrapped(AmphyGizmo::rotate?\"Rotate rings: one selected object, authored Euler angles.\":\"Move: world axes, single object or selected group.\");\n    ImGui::TextDisabled(\"Drag handle. Preview only until release.\");\n    ImGui::EndDisabled();"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        RECT rect{};\n        if(scene->ModernMarquee(rect)){",
    "neu": "        CPoint center,tips[3],preview,rings[3][49];bool visible[3]{},previewValid=false,rotation=false,ringVisible[3][49]{};int active=-1;float amount=0;\n        if(scene->ModernGizmoView(center,tips,visible,active,amount,preview,previewValid,rotation,rings,ringVisible)){\n            const auto base=ImGui::GetMainViewport()->Pos;\n            auto* draw=ImGui::GetForegroundDrawList(ImGui::GetMainViewport());\n            auto* central=ImGui::DockBuilderGetCentralNode(ImHashStr(\"AmphyEditorDock\"));\n            if(central){\n                draw->PushClipRect(central->Pos,ImVec2(central->Pos.x+central->Size.x,central->Pos.y+central->Size.y),true);\n                const ImVec2 origin(base.x+center.x,base.y+center.y);\n                const ImU32 colors[3]={IM_COL32(232,83,83,255),IM_COL32(85,207,115,255),IM_COL32(77,156,244,255)};\n                const char* labels[3]={rotation?\"Pitch\":\"X\",rotation?\"Yaw\":\"Y\",rotation?\"Roll\":\"Z\"};\n                if(rotation){\n                    for(int i=0;i<3;++i){\n                        const ImU32 color=active==i?IM_COL32(255,215,95,255):colors[i];\n                        for(int j=1;j<49;++j)if(ringVisible[i][j]&&ringVisible[i][j-1]){\n                            const auto& p=rings[i][j-1];const auto& q=rings[i][j];\n                            draw->AddLine(ImVec2(base.x+p.x,base.y+p.y),ImVec2(base.x+q.x,base.y+q.y),color,active==i?4.f:2.5f);\n                        }\n                        const int label=(i*8+4)%48;\n                        if(ringVisible[i][label])draw->AddText(ImVec2(base.x+rings[i][label].x+3,base.y+rings[i][label].y),color,labels[i]);\n                    }\n                }else for(int i=0;i<3;++i)if(visible[i]){\n                    const ImVec2 tip(base.x+tips[i].x,base.y+tips[i].y);\n                    const float dx=tip.x-origin.x,dy=tip.y-origin.y;\n                    const float length=std::sqrt(dx*dx+dy*dy);\n                    if(length<1)continue;\n                    const float ux=dx/length,uy=dy/length;\n                    const ImU32 color=active==i?IM_COL32(255,215,95,255):colors[i];\n                    draw->AddLine(origin,tip,color,active==i?4.f:2.5f);\n                    draw->AddTriangleFilled(tip,ImVec2(tip.x-ux*12-uy*5,tip.y-uy*12+ux*5),\n                        ImVec2(tip.x-ux*12+uy*5,tip.y-uy*12-ux*5),color);\n                    draw->AddText(ImVec2(tip.x+ux*8,tip.y+uy*8),color,labels[i]);\n                }\n                draw->AddCircleFilled(origin,3.f,IM_COL32(230,230,230,255));\n                if(active>=0){\n                    char text[96];snprintf(text,sizeof(text),\"%s  %+.1f %s (preview)\",labels[active],amount,rotation?\"deg\":\"cm\");\n                    draw->AddText(ImVec2(origin.x+10,origin.y+14),IM_COL32(255,215,95,255),text);\n                    if(previewValid){\n                        const ImVec2 target(base.x+preview.x,base.y+preview.y);\n                        draw->AddLine(origin,target,IM_COL32(255,215,95,180),2);\n                        draw->AddCircle(target,6,IM_COL32(255,215,95,255),0,2);\n                    }\n                }\n                draw->PopClipRect();\n            }\n        }\n        RECT rect{};\n        if(scene->ModernMarquee(rect)){"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous diagnostic anchor: '+e.p+' '+e.old.slice(0,100));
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
// Stage both new headers as part of the same rollback-capable transaction.
for(const name of ["TransformGizmo.h","TransformGizmoMath.h"]){
 const file=path.join(base,"WorldEditor","ModernUI",name);
 const desired=fs.readFileSync(path.join(__dirname,"..","ui",name));
 const original=fs.existsSync(file)?fs.readFileSync(file):null;
 if(original&&!original.equals(desired))throw Error("Existing gizmo header differs: "+file);
 if(!original)changes.set(file,{original:null,source:desired.toString("latin1")});
}
const modified=[...changes].filter(([p,e])=>!e.original||!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Transform gizmo already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-transform-gizmo-backup-'));
const manifest=[];
for(const [file,e] of modified){
 if(!e.original){manifest.push({path:file,created:true});continue;}
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified){if(e.original)fs.writeFileSync(file,e.original);else if(fs.existsSync(file))fs.unlinkSync(file);}throw err;}
console.log('[OK] Transform gizmo installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics DLL or assets changed.');
