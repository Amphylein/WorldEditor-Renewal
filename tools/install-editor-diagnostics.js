// GPL-3.0. Install bounded session diagnostics after existing editor patches.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-editor-diagnostics.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const base=path.join(root,'metin2_client','Srcs','Client');
const edits=[
  {
    "p": "WorldEditor/WorldEditor.cpp",
    "old": "#include \"WorldEditor.h\"",
    "neu": "#include \"WorldEditor.h\"\n#include \"../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/WorldEditor.cpp",
    "old": "BOOL CWorldEditorApp::InitInstance()\n{",
    "neu": "BOOL CWorldEditorApp::InitInstance()\n{\n    if(AmphyEditorDiag::Init(__DATE__ \" \" __TIME__))OpenLogFile();\n    else {\n        OutputDebugStringW(L\"WorldEditor: session diagnostics unavailable.\\n\");\n        ::MessageBoxW(nullptr,L\"Session diagnostics could not be opened. Check write permissions in the logs folder and close other editor instances. Continuing without session logging.\",L\"WorldEditor diagnostics\",MB_OK|MB_ICONWARNING);\n    }\n    AmphyEditorDiag::Phase(\"application initialization\");"
  },
  {
    "p": "WorldEditor/WorldEditor.cpp",
    "old": "int CWorldEditorApp::ExitInstance()\n{",
    "neu": "int CWorldEditorApp::ExitInstance()\n{\n    AmphyEditorDiag::Phase(\"application shutdown\");\n    AmphyEditorDiag::Log(\"SESSION\",\"Shutdown started\");"
  },
  {
    "p": "WorldEditor/WorldEditor.cpp",
    "old": "\treturn CWinApp::ExitInstance();",
    "neu": "    const int result=CWinApp::ExitInstance();\n    AmphyEditorDiag::End();\n    return result;"
  },
  {
    "p": "EterBase/Debug.cpp",
    "old": "#include \"Debug.h\"",
    "neu": "#include \"Debug.h\"\n#include \"EditorDiagnostics.h\""
  },
  {
    "p": "EterBase/Debug.cpp",
    "old": "void Write(const char * c_pszMsg) const\n\t\t{",
    "neu": "void Write(const char * c_pszMsg) const\n        {\n            if(AmphyEditorDiag::Enabled()){\n                AmphyEditorDiag::Log(\"ENGINE\",\"%s\",c_pszMsg?c_pszMsg:\"(null)\");\n                return;\n            }"
  },
  {
    "p": "EterBase/Debug.cpp",
    "old": "void OpenLogFile(bool bUseLogFIle)\n{",
    "neu": "void OpenLogFile(bool bUseLogFIle)\n{\n    // Editor diagnostics owns a bounded sink. Avoid legacy unbounded\n    // log.txt/syserr.txt redirection in this executable only.\n    if(AmphyEditorDiag::Requested()){isLogFile=AmphyEditorDiag::Enabled();return;}"
  },
  {
    "p": "EterBase/Debug.cpp",
    "old": "void LogBox(const char* c_szMsg, const char * c_szCaption, HWND hWnd)\n{",
    "neu": "void LogBox(const char* c_szMsg, const char * c_szCaption, HWND hWnd)\n{\n    AmphyEditorDiag::Log(\"DIALOG\",\"%s: %s\",c_szCaption?c_szCaption:\"LOG\",c_szMsg?c_szMsg:\"(null)\");"
  },
  {
    "p": "EterBase/Debug.cpp",
    "old": "len = _vsnprintf(szBuf + len, sizeof(szBuf) - (len + 1), c_szFormat, args) + len;",
    "neu": "// _vsnprintf can return -1 for truncation and leave no terminator.\n    _vsnprintf_s(szBuf+len,sizeof(szBuf)-len-1,_TRUNCATE,c_szFormat,args);\n    len=static_cast<int>(strlen(szBuf));"
  },
  {
    "p": "EterGrnLib/Thing.cpp",
    "old": "#include \"StdAfx.h\"",
    "neu": "#include \"StdAfx.h\"\n#include \"../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "EterGrnLib/Thing.cpp",
    "old": "bool CGraphicThing::OnLoad(int iSize, const void * c_pvBuf)\n{",
    "neu": "bool CGraphicThing::OnLoad(int iSize, const void * c_pvBuf)\n{\n    AmphyEditorDiag::Phase(\"Granny GR2 decode\");\n    AmphyEditorDiag::Log(\"GR2\",\"BEGIN file=%s bytes=%d\",GetFileNameString().c_str(),iSize);"
  },
  {
    "p": "EterGrnLib/Thing.cpp",
    "old": "\tLoadModels();\n\tLoadMotions();\n\treturn true;",
    "neu": "    AmphyEditorDiag::Log(\"GR2\",\"Decoded file=%s models=%d animations=%d\",GetFileNameString().c_str(),m_pgrnFileInfo->ModelCount,m_pgrnFileInfo->AnimationCount);\n    AmphyEditorDiag::Phase(\"Granny LoadModels\");\n    AmphyEditorDiag::Log(\"GR2\",\"LoadModels BEGIN file=%s\",GetFileNameString().c_str());\n    LoadModels();\n    AmphyEditorDiag::Phase(\"Granny LoadMotions\");\n    AmphyEditorDiag::Log(\"GR2\",\"LoadMotions BEGIN file=%s\",GetFileNameString().c_str());\n    LoadMotions();\n    AmphyEditorDiag::Log(\"GR2\",\"END file=%s\",GetFileNameString().c_str());\n    AmphyEditorDiag::Phase(\"GR2 load returned\");\n    return true;"
  },
  {
    "p": "WorldEditor/MainFrm.h",
    "old": "\t\tvirtual BOOL PreCreateWindow (CREATESTRUCT& cs);",
    "neu": "\t\tvirtual BOOL PreCreateWindow (CREATESTRUCT& cs);\n        BOOL OnCommand(WPARAM wParam, LPARAM lParam) override;"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "#include \"MainFrm.h\"",
    "neu": "#include \"MainFrm.h\"\n#include \"../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "BOOL CMainFrame::PreCreateWindow (CREATESTRUCT& cs)",
    "neu": "BOOL CMainFrame::OnCommand(WPARAM wParam, LPARAM lParam)\n{\n    wchar_t label[256]{};\n    if(const auto menu=::GetMenu(GetSafeHwnd()))\n        ::GetMenuStringW(menu,LOWORD(wParam),label,_countof(label),MF_BYCOMMAND);\n    AmphyEditorDiag::Phase(\"MFC command\");\n    AmphyEditorDiag::Log(\"MFC\",\"BEGIN command=%u notify=%u menu=%ls\",unsigned(LOWORD(wParam)),unsigned(HIWORD(wParam)),label);\n    const BOOL handled=CFrameWnd::OnCommand(wParam,lParam);\n    AmphyEditorDiag::Log(\"MFC\",\"END command=%u handled=%d\",unsigned(LOWORD(wParam)),int(handled));\n    return handled;\n}\nBOOL CMainFrame::PreCreateWindow (CREATESTRUCT& cs)"
  },
  {
    "p": "WorldEditor/MainFrm.cpp",
    "old": "void CMainFrame::ModernExecute(WPARAM command, LPARAM value)\n{",
    "neu": "void CMainFrame::ModernExecute(WPARAM command, LPARAM value)\n{\n    AmphyEditorDiag::Phase(\"modern command dispatch\");\n    AmphyEditorDiag::Log(\"COMMAND\",\"dispatch id=%llu value=%lld\",static_cast<unsigned long long>(command),static_cast<long long>(value));"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "#include \"WorldEditorView.h\"",
    "neu": "#include \"WorldEditorView.h\"\n#include \"../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "LRESULT CWorldEditorView::WindowProc(UINT message, WPARAM wParam, LPARAM lParam)\n{",
    "neu": "LRESULT CWorldEditorView::WindowProc(UINT message, WPARAM wParam, LPARAM lParam)\n{\n    if(message==AmphyUI::CommandMessage){\n        AmphyEditorDiag::Phase(\"modern command message\");\n        AmphyEditorDiag::Log(\"COMMAND\",\"receive id=%llu value=%lld\",static_cast<unsigned long long>(wParam),static_cast<long long>(lParam));\n    }"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "void CWorldEditorView::Process()\n{",
    "neu": "void CWorldEditorView::Process()\n{\n    AmphyEditorDiag::Phase(\"frame begin\");"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tCResourceManager::Instance().Update();",
    "neu": "    AmphyEditorDiag::Phase(\"resource update\");\n\tCResourceManager::Instance().Update();"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tpScene->Update();",
    "neu": "    AmphyEditorDiag::Phase(\"scene update\");\n\tpScene->Update();"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "\tpScene->Render (true);",
    "neu": "    AmphyEditorDiag::Phase(\"scene render\");\n\tpScene->Render (true);"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "void CWorldEditorView::RunLButtonDown (UINT nFlags, CPoint point)\n{",
    "neu": "void CWorldEditorView::RunLButtonDown (UINT nFlags, CPoint point)\n{\n    AmphyEditorDiag::Phase(\"viewport left click\");\n    AmphyEditorDiag::Log(\"VIEWPORT\",\"left click x=%ld y=%ld flags=%u\",point.x,point.y,nFlags);"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "void CWorldEditorView::RunRButtonDown()\n{",
    "neu": "void CWorldEditorView::RunRButtonDown()\n{\n    AmphyEditorDiag::Phase(\"viewport right click\");\n    AmphyEditorDiag::Log(\"VIEWPORT\",\"right click\");"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "#include \"SceneMap.h\"",
    "neu": "#include \"SceneMap.h\"\n#include \"../../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::ChangeCursor (DWORD dwCRC)\n{",
    "neu": "void CSceneMap::ChangeCursor (DWORD dwCRC)\n{\n    AmphyEditorDiag::Phase(\"asset placement cursor\");\n    AmphyEditorDiag::Log(\"ASSET\",\"ChangeCursor BEGIN crc=%lu\",static_cast<unsigned long>(dwCRC));"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "\tm_CursorRenderer.SetCursor (dwCRC);",
    "neu": "\tm_CursorRenderer.SetCursor (dwCRC);\n    AmphyEditorDiag::Log(\"ASSET\",\"ChangeCursor END crc=%lu\",static_cast<unsigned long>(dwCRC));"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "void CSceneMap::RefreshCursor()\n{",
    "neu": "void CSceneMap::RefreshCursor()\n{\n    AmphyEditorDiag::Phase(\"asset cursor reload\");\n    AmphyEditorDiag::Log(\"ASSET\",\"RefreshCursor crc=%lu\",static_cast<unsigned long>(m_dwCursorObjectCRC));"
  },
  {
    "p": "WorldEditor/DataCtrl/MapManagerAccessor.cpp",
    "old": "#include \"MapManagerAccessor.h\"",
    "neu": "#include \"MapManagerAccessor.h\"\n#include \"../../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/DataCtrl/MapManagerAccessor.cpp",
    "old": "bool CMapManagerAccessor::LoadMap (const std::string & c_rstrMapName)\n{",
    "neu": "bool CMapManagerAccessor::LoadMap (const std::string & c_rstrMapName)\n{\n    AmphyEditorDiag::Phase(\"map load\");\n    AmphyEditorDiag::Log(\"MAP\",\"LoadMap BEGIN name=%s\",c_rstrMapName.c_str());"
  },
  {
    "p": "WorldEditor/DataCtrl/MapManagerAccessor.cpp",
    "old": "bool CMapManagerAccessor::SaveMap (const char* c_szMapName)\n{",
    "neu": "bool CMapManagerAccessor::SaveMap (const char* c_szMapName)\n{\n    AmphyEditorDiag::Phase(\"map save\");\n    AmphyEditorDiag::Log(\"MAP\",\"SaveMap BEGIN name=%s\",c_szMapName?c_szMapName:\"(current)\");"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "#include <filesystem>",
    "neu": "#include <filesystem>\n#include \"../../EterBase/EditorDiagnostics.h\""
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "inline void LoadMesh(){",
    "neu": "inline void LoadMesh(){\n    AmphyEditorDiag::Phase(\"asset preview load\");\n    AmphyEditorDiag::Log(\"ASSET\",\"Preview BEGIN crc=%lu model=%ls\",static_cast<unsigned long>(crc),model.c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        auto* res=rm.GetResourcePointer(file.c_str());",
    "neu": "        AmphyEditorDiag::Phase(\"asset preview resource lookup\");\n        auto* res=rm.GetResourcePointer(file.c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "        auto* thing=static_cast<CGraphicThing*>(res);ref.SetPointer(thing);",
    "neu": "        AmphyEditorDiag::Phase(\"asset preview reference\");\n        auto* thing=static_cast<CGraphicThing*>(res);ref.SetPointer(thing);\n        AmphyEditorDiag::Log(\"ASSET\",\"Preview models=%d\",thing->GetModelCount());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "                const int nv=GrannyGetMeshVertexCount(raw),ni=GrannyGetMeshIndexCount(raw);",
    "neu": "                AmphyEditorDiag::Phase(\"asset preview mesh counts\");\n                const int nv=GrannyGetMeshVertexCount(raw),ni=GrannyGetMeshIndexCount(raw);\n                AmphyEditorDiag::Log(\"ASSET\",\"Preview mesh model=%d mesh=%d vertices=%d indices=%d\",i,j,nv,ni);"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "                GrannyCopyMeshVertices(raw,GrannyPNT3322VertexType,vertices.data());",
    "neu": "                AmphyEditorDiag::Phase(\"asset preview GrannyCopyMeshVertices\");\n                GrannyCopyMeshVertices(raw,GrannyPNT3322VertexType,vertices.data());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "                GrannyCopyMeshIndices(raw,sizeof(unsigned int),indices.data());",
    "neu": "                AmphyEditorDiag::Phase(\"asset preview GrannyCopyMeshIndices\");\n                GrannyCopyMeshIndices(raw,sizeof(unsigned int),indices.data());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    }catch(const std::exception& e){triangles.clear();meshStatus=e.what();}",
    "neu": "    }catch(const std::exception& e){triangles.clear();meshStatus=e.what();AmphyEditorDiag::Log(\"ASSET\",\"Preview exception=%s\",e.what());}\n    AmphyEditorDiag::Log(\"ASSET\",\"Preview END crc=%lu triangles=%zu status=%s\",static_cast<unsigned long>(crc),triangles.size(),meshStatus.c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "inline void Select(DWORD value,const std::string& label){",
    "neu": "inline void Select(DWORD value,const std::string& label){\n    AmphyEditorDiag::Phase(\"asset selection\");\n    AmphyEditorDiag::Log(\"ASSET\",\"Select crc=%lu label=%s\",static_cast<unsigned long>(value),label.c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "inline void Start(const wchar_t* mode){",
    "neu": "inline void Start(const wchar_t* mode){\n    AmphyEditorDiag::Phase(\"asset tool start\");\n    AmphyEditorDiag::Log(\"TOOL\",\"start mode=%ls crc=%lu model=%ls\",mode,static_cast<unsigned long>(crc),model.c_str());"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "    const bool same=jobCRC==crc&&jobModel==model;",
    "neu": "    AmphyEditorDiag::Log(\"TOOL\",\"exit code=%lu ok=%d crc=%lu model=%ls job=%ls\",static_cast<unsigned long>(code),int(ok),static_cast<unsigned long>(jobCRC),jobModel.c_str(),jobFolder.c_str());\n    const bool same=jobCRC==crc&&jobModel==model;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "void post(Command c,LPARAM value=0) {",
    "neu": "void post(Command c,LPARAM value=0) {\n    AmphyEditorDiag::Log(\"COMMAND\",\"post id=%llu value=%lld\",static_cast<unsigned long long>(c),static_cast<long long>(value));"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "void Render(HWND hwnd,IDirect3DDevice9* device,CWorldEditorDoc& doc,CMainFrame& frame) {",
    "neu": "void Render(HWND hwnd,IDirect3DDevice9* device,CWorldEditorDoc& doc,CMainFrame& frame) {\n    AmphyEditorDiag::Phase(\"ImGui render\");"
  },
  {
    "p": "WorldEditor/ModernUI/AssetPreview.h",
    "old": "namespace AmphyUI::AssetPreview {",
    "neu": "#include <utility>\nnamespace AmphyEditorDiagUI {\n#define AMPHY_DIAG_WIDGET(name) template<class... A> inline bool name(const char* label,A&&... args){ \\\n    const bool activated=(ImGui::name)(label,std::forward<A>(args)...); \\\n    if(activated){AmphyEditorDiag::Phase(\"ImGui \" #name);AmphyEditorDiag::Log(\"IMGUI\",#name \" label=%s\",label?label:\"(null)\");} \\\n    return activated; }\nAMPHY_DIAG_WIDGET(Button)\nAMPHY_DIAG_WIDGET(MenuItem)\nAMPHY_DIAG_WIDGET(Selectable)\nAMPHY_DIAG_WIDGET(Checkbox)\n#undef AMPHY_DIAG_WIDGET\n}\nnamespace AmphyUI::AssetPreview {"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "    wchar_t path[MAX_PATH]{};\n    const DWORD n=GetTempPathW(MAX_PATH,path);\n    if(!n||n>=MAX_PATH)return;\n    if(_snwprintf_s(path+n,MAX_PATH-n,_TRUNCATE,L\"AmphyWorldEditor-perf-%lu.log\",GetCurrentProcessId())<0)return;\n",
    "neu": "    if(!AmphyEditorDiag::Enabled())return;\n"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "    FILE* f=nullptr;\n    if(_wfopen_s(&f,path,L\"a\")||!f)return;\n    std::fprintf(f,\"tick_ms=%llu phase=%s ms=%llu private_mb=%llu working_mb=%llu system_load_pct=%lu available_mb=%llu handles=%lu mem_ok=%d system_ok=%d\\n\",\n        static_cast<unsigned long long>(GetTickCount64()),phase,static_cast<unsigned long long>(elapsed),\n        static_cast<unsigned long long>(mem.PrivateUsage/(1024ull*1024)),\n        static_cast<unsigned long long>(mem.WorkingSetSize/(1024ull*1024)),\n        static_cast<unsigned long>(sys.dwMemoryLoad),static_cast<unsigned long long>(sys.ullAvailPhys/(1024ull*1024)),\n        static_cast<unsigned long>(handles),int(ok),int(sysOk));\n    std::fclose(f);",
    "neu": "    AmphyEditorDiag::Log(\"PERF\",\"tick_ms=%llu phase=%s ms=%llu private_mb=%llu working_mb=%llu system_load_pct=%lu available_mb=%llu handles=%lu mem_ok=%d system_ok=%d\",\n        static_cast<unsigned long long>(GetTickCount64()),phase,static_cast<unsigned long long>(elapsed),\n        static_cast<unsigned long long>(mem.PrivateUsage/(1024ull*1024)),\n        static_cast<unsigned long long>(mem.WorkingSetSize/(1024ull*1024)),\n        static_cast<unsigned long>(sys.dwMemoryLoad),static_cast<unsigned long long>(sys.ullAvailPhys/(1024ull*1024)),\n        static_cast<unsigned long>(handles),int(ok),int(sysOk));"
  },
  {
    "p": "WorldEditor/WorldEditorView.cpp",
    "old": "m_Screen.End();",
    "neu": "AmphyEditorDiag::Phase(\"frame present\");\n    m_Screen.End();\n    AmphyEditorDiag::Phase(\"frame complete\");"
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
const wrap=function wrap(s){return s.replace(/\bImGui::(Button|MenuItem|Selectable|Checkbox)\(/g,'AmphyEditorDiagUI::$1(');};
const changes=new Map();
for(const e of edits){
 const file=path.join(base,e.p);
 if(!changes.has(file)){const original=fs.readFileSync(file);changes.set(file,{original,source:original.toString('latin1')});}
 const entry=changes.get(file);entry.source=apply(entry.source,e);
}
for(const [file,e] of changes)if(/[\\/]ModernUI[\\/](ModernUI\.cpp|AssetPreview\.h)$/.test(file))e.source=wrap(e.source);
const header=path.join(base,'EterBase','EditorDiagnostics.h');
const desired=fs.readFileSync(path.join(__dirname,'..','diagnostics','EditorDiagnostics.h'));
const existingHeader=fs.existsSync(header)?fs.readFileSync(header):null;
const upgradeHeader=existingHeader&&!existingHeader.equals(desired);
if(upgradeHeader&&!Buffer.from(existingHeader.toString('latin1').replace('_CRT_RP_INSTALL','_CRT_RPTHOOK_INSTALL'),'latin1').equals(desired))
 throw Error('Existing diagnostic header differs; preserve it and inspect before replacing');
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length&&fs.existsSync(header)&&!upgradeHeader){console.log('[OK] Editor diagnostics already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-editor-diagnostics-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
const createHeader=!fs.existsSync(header);
if(createHeader)manifest.push({path:header,created:true});
if(upgradeHeader){const dest=path.join(backup,'diagnostics-header.bak');fs.writeFileSync(dest,existingHeader);manifest.push({path:header,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{if(createHeader)fs.writeFileSync(header,desired,{flag:'wx'});else if(upgradeHeader)fs.writeFileSync(header,desired);for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);if(createHeader&&fs.existsSync(header))fs.unlinkSync(header);if(upgradeHeader)fs.writeFileSync(header,existingHeader);throw err;}
console.log('[OK] Editor diagnostics installed; backup '+backup);
console.log('Rebuild WorldEditor only; no native physics DLL or asset changes.');
