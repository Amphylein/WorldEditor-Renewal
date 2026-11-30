// GPL-3.0. Stage only new UI files and targeted hooks into the working editor.
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const pin='3912b3d9a9c1b3f17431aebafd86d2f40ee6e59c';
const args=process.argv.slice(2);
if(args.length!==2)throw Error('Usage: node tools/install-modern-ui.js <AC_work-editor-test> <local imgui checkout>');
const ac=fs.realpathSync(args[0]),imgui=fs.realpathSync(args[1]);
if(path.basename(ac).toLowerCase()!=='ac_work-editor-test')throw Error('Use only the disposable AC_work-editor-test checkout');
const editor=path.join(ac,'metin2_client','Srcs','Client','WorldEditor');
const root=path.resolve(__dirname,'..'),ui=path.join(root,'ui');
const overlay=path.join(ac,'amphy-modern-ui-backup');
if(fs.existsSync(overlay))throw Error('Already installed or backup exists; use restore-modern-ui.js first');
const rev=cp.execFileSync('git',['-C',imgui,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(rev!==pin)throw Error('Wrong ImGui revision; use pinned commit '+pin);
if(cp.execFileSync('git',['-C',imgui,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim())throw Error('Modified ImGui checkout');
const changes=new Map();
const read=p=>fs.readFileSync(path.join(editor,p)).toString('latin1');
const one=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Missing/ambiguous anchor: '+a.slice(0,120));return s.replace(a,()=>b)};
const after=(s,a,b)=>one(s,a,a+b);
const hook=p=>fs.readFileSync(path.join(ui,p),'latin1');
function edit(p,fn){changes.set(p,Buffer.from(fn(read(p)),'latin1'));}
edit('WorldEditorView.h',s=>after(s,'virtual void OnDraw (CDC* pDC);','\n        virtual LRESULT WindowProc(UINT message, WPARAM wParam, LPARAM lParam) override;\n        virtual BOOL PreTranslateMessage(MSG* pMsg) override;'));
edit('WorldEditorView.cpp',s=>{
 s=after(s,'#include "WorldEditorView.h"','\n#include "ModernUI/ModernUI.h"');
 s=after(s,'CWorldEditorView::~CWorldEditorView()\n{'.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n'),'\n    AmphyUI::Shutdown();');
 s=one(s,'rDevice.ResizeBackBuffer (cx, cy);','AmphyUI::BeforeReset();\n        rDevice.ResizeBackBuffer (cx, cy);');
 s=one(s,'if (SIZE_MAXIMIZED == nType || SIZE_RESTORED == nType)','if (cx <= 0 || cy <= 0 || nType == SIZE_MINIMIZED) { CView::OnSize(nType,cx,cy); return; }\n    if (SIZE_MAXIMIZED == nType || SIZE_RESTORED == nType)');
 s=one(s,'if (IsLocked())','CRect viewRect; GetClientRect(&viewRect);\n    if (viewRect.Width()<=0 || viewRect.Height()<=0 || ::IsIconic(::GetAncestor(GetSafeHwnd(),GA_ROOT))) return;\n    if (IsLocked())');
 s=one(s,'m_Screen.Begin();','if (!m_Screen.Begin()) return;');
 s=one(s,'m_Screen.End();','AmphyUI::Render(GetSafeHwnd(), ((CWorldEditorApp*)AfxGetApp())->GetGraphicDevice().GetDevice(), *pDoc, *(CMainFrame*)AfxGetMainWnd());\n    m_Screen.End();');
 return s+'\n'+hook('ViewHooks.inc');
});
edit('WorldEditor.cpp',s=>{s=after(s,'#include "WorldEditorView.h"','\n#include "ModernUI/ModernUI.h"');return one(s,'m_GraphicDevice.Destroy();','AmphyUI::Shutdown();\n    m_GraphicDevice.Destroy();')});
edit('MainFrm.h',s=>{s=after(s,'#include "Resource.h"','\n#include "ModernUI/ModernUI.h"');return after(s,'void UpdateMapControlBar();','\n        void ModernExecute(WPARAM command, LPARAM value);\n        void ModernCollectAssets(std::vector<AmphyUI::Asset>& result);')});
edit('MainFrm.cpp',s=>after(s,'#include "DataCtrl/MapAccessorOutdoor.h"','\n#include "ModernUI/ModernUI.h"\n#include "DataCtrl/MapAccessorTerrain.h"')+'\n'+hook('FrameHooks.inc'));
edit('Scene/SceneMap.h',s=>after(s,'void RefreshArea();',hook('SceneHooks.inc')));
// Fix actual x64 bitmap handle truncation in the retained toolbar.
edit('ToolBar/ToolBar256.cpp',s=>{
 s=one(s,'addBitmap.nID = (UINT)hbmImageWell;','addBitmap.nID = reinterpret_cast<UINT_PTR>(hbmImageWell);');
 s=one(s,'replaceBitmap.nIDOld = (UINT)m_hbmImageWell;','replaceBitmap.nIDOld = reinterpret_cast<UINT_PTR>(m_hbmImageWell);');
 s=one(s,'replaceBitmap.nIDNew = (UINT)hbmImageWell;','replaceBitmap.nIDNew = reinterpret_cast<UINT_PTR>(hbmImageWell);');
 s=one(s,'VERIFY (::GetObject (hbmImageWell, sizeof (BITMAP), &bitmap));','if (!hbmImageWell || ::GetObject(hbmImageWell,sizeof(BITMAP),&bitmap)!=sizeof(BITMAP) || m_sizeImage.cx<=0 || bitmap.bmWidth<m_sizeImage.cx) return FALSE;');
 s=one(s,'hbmImageWell = GetBitmap256 (hInstImageWell, hRsrcImageWell, FALSE);','hbmImageWell = static_cast<HBITMAP>(::LoadImage(hInstImageWell,lpszResourceName,IMAGE_BITMAP,0,0,LR_CREATEDIBSECTION|LR_LOADMAP3DCOLORS));\n    if (!hbmImageWell) return FALSE;');
 s=one(s,'if (!AddReplaceBitmap (hbmImageWell))\r\n'.replace(/\r\n/g,s.includes('\r\n')?'\r\n':'\n')+'\t{\r\n'.replace(/\r\n/g,s.includes('\r\n')?'\r\n':'\n')+'\t\treturn FALSE;','if (!AddReplaceBitmap (hbmImageWell))\n    {\n        ::DeleteObject(hbmImageWell);\n        return FALSE;');
 return s;
});
// Only selected upstream sources, pinned and clean, with license.
const vendor=['imgui.h','imgui_internal.h','imconfig.h','imstb_rectpack.h','imstb_textedit.h','imstb_truetype.h','imgui.cpp','imgui_draw.cpp','imgui_tables.cpp','imgui_widgets.cpp','backends/imgui_impl_dx9.h','backends/imgui_impl_dx9.cpp','backends/imgui_impl_win32.h','backends/imgui_impl_win32.cpp','LICENSE.txt'];
for(const p of vendor)changes.set('ModernUI/imgui/'+p,fs.readFileSync(path.join(imgui,p)));
for(const p of ['ModernUI.h','ModernUI.cpp'])changes.set('ModernUI/'+p,fs.readFileSync(path.join(ui,p)));
edit('WorldEditor.vcxproj',s=>{
 const pattern=/<ItemDefinitionGroup Condition="[^"]*'Debug\|x64'[^"]*">[\s\S]*?<\/ItemDefinitionGroup>/g;
 const matches=[...s.matchAll(pattern)];if(matches.length!==1)throw Error('Expected Debug|x64 project settings');
 const block=matches[0][0];const updated=block.replace(/<AdditionalIncludeDirectories>([^<]*)<\/AdditionalIncludeDirectories>/,(_,old)=>'<AdditionalIncludeDirectories>$(ProjectDir)ModernUI\\imgui;'+old+'</AdditionalIncludeDirectories>');
 if(block===updated)throw Error('Missing include directories');
 s=one(s,block,updated);
 const entries=['ModernUI\\ModernUI.cpp',...vendor.filter(x=>x.endsWith('.cpp')).map(x=>'ModernUI\\imgui\\'+x.replace(/\//g,'\\'))];
 const group='<ItemGroup>\n'+entries.map(p=>'    <ClCompile Include="'+p+'"><PrecompiledHeader>NotUsing</PrecompiledHeader></ClCompile>').join('\n')+'\n  </ItemGroup>\n  ';
 return one(s,'<Import Project="$(VCTargetsPath)\\Microsoft.Cpp.targets" />',group+'<Import Project="$(VCTargetsPath)\\Microsoft.Cpp.targets" />');
});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const manifest=[];
for(const [p,b] of changes) {
 const dest=path.join(editor,p);const exists=fs.existsSync(dest);
 if(p.startsWith('ModernUI/')&&exists)throw Error('Refusing to overwrite '+dest);
 manifest.push({p,exists,sha:hash(b)});
}
fs.mkdirSync(overlay);
try {
 for(const m of manifest)if(m.exists) {const backup=path.join(overlay,m.p);fs.mkdirSync(path.dirname(backup),{recursive:true});fs.copyFileSync(path.join(editor,m.p),backup);}
 fs.writeFileSync(path.join(overlay,'manifest.json'),JSON.stringify(manifest,null,2));
 for(const [p,b] of changes){const dest=path.join(editor,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,b);}
}catch(e){for(const m of manifest){const dest=path.join(editor,m.p);if(m.exists){const backup=path.join(overlay,m.p);if(fs.existsSync(backup))fs.copyFileSync(backup,dest);}else if(fs.existsSync(dest))fs.unlinkSync(dest);}throw e;}
console.log('Modern UI staged. Full Debug|x64 rebuild required. F12 switches UI; AMPHY_EDITOR_UI=legacy starts without overlay.');
