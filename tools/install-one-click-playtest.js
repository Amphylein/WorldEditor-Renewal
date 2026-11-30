// GPL-3.0. Apply after W8 and precise controls; preserve other staged changes.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const edits=[
  {
    "path": "DataCtrl/MapCompilerLauncher.h",
    "old": "const std::filesystem::path& output,std::string& error)",
    "new": "const std::filesystem::path& output,std::string& error,\n                             HANDLE* trackedProcess=nullptr, bool automaticPlaytest=false)"
  },
  {
    "path": "DataCtrl/MapCompilerLauncher.h",
    "old": "const auto script=EnvPath(L\"AMPHY_EDITOR_MAP_SCRIPT\");",
    "new": "auto script=EnvPath(L\"AMPHY_EDITOR_MAP_SCRIPT\");\n    if (automaticPlaytest && script.is_absolute()) script=script.parent_path()/L\"prepare-playtest.js\";"
  },
  {
    "path": "DataCtrl/MapCompilerLauncher.h",
    "old": "CloseHandle(process.hThread);CloseHandle(process.hProcess);",
    "new": "CloseHandle(process.hThread);\n    if (trackedProcess) *trackedProcess=process.hProcess;\n    else CloseHandle(process.hProcess);"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        void StartPlaytest();",
    "new": "        void StartPlaytest();\n        bool PlaytestPreparing() const { return m_playBuildProcess!=nullptr; }"
  },
  {
    "path": "Scene/SceneMap.h",
    "old": "        void UpdatePlaytest();",
    "new": "        HANDLE m_playBuildProcess=nullptr;\n        std::filesystem::path m_playBuildMap,m_playBuildOutput,m_playBuildDll;\n        unsigned long long m_playBuildGeneration=0;\n        void PollPlaytestBuild();\n        void StartPreparedPlaytest();\n        void UpdatePlaytest();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    UpdatePlaytest();",
    "new": "    PollPlaytestBuild();\n    UpdatePlaytest();"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "void CSceneMap::StartPlaytest()\n{\n    if(!ms_Camera)return;",
    "new": "void CSceneMap::StartPlaytest()\n{\n    namespace fs=std::filesystem;\n    if(m_playActive||m_playBuildProcess||!m_pMapManagerAccessor||!m_pMapManagerAccessor->IsMapReady())return;\n    if(!m_pMapManagerAccessor->IsAbsoluteObjectZ()){\n        LogBox(\"[ERROR] Create or open an explicit Jolt (absolute-z-v1) map. Legacy maps are not converted implicitly.\");\n        return;\n    }\n    try {\n        const auto dll=AmphyEditor::EnvPath(L\"AMPHY_EDITOR_PHYSICS_DLL\");\n        if(!dll.is_absolute()||!fs::is_regular_file(dll)){\n            LogBox(\"[ERROR] Configure AMPHY_EDITOR_PHYSICS_DLL to the current W8 bridge.\");return;\n        }\n        // Verify the additive play exports before saving or compiling.\n        const auto module=LoadLibraryExW(dll.c_str(),nullptr,LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR|LOAD_LIBRARY_SEARCH_SYSTEM32);\n        if(!module){LogBox(\"[ERROR] Cannot load configured physics DLL.\");return;}\n        const bool exports=GetProcAddress(module,\"AmphyEditorBridgePlayStart\")&&GetProcAddress(module,\"AmphyEditorBridgePlayStep\");\n        FreeLibrary(module);\n        if(!exports){LogBox(\"[ERROR] Physics DLL has no W8 playtest exports. Rebuild native tools.\");return;}\n        if(!m_pMapManagerAccessor->SaveMap()){\n            LogBox(\"[ERROR] Save failed; playtest not started.\");return;\n        }\n        const auto source=fs::canonical(fs::absolute(m_pMapAccessor->GetName()));\n        const auto cache=fs::temp_directory_path()/L\"AmphyWorldEditor-playtest\";\n        fs::create_directories(cache);\n        // Each run has an exclusively reserved parent, never a previous package.\n        fs::path run;\n        bool reserved=false;\n        for(unsigned int i=0;i<32;++i){\n            run=cache/(std::to_wstring(GetCurrentProcessId())+L\"-\"+std::to_wstring(GetTickCount64())+L\"-\"+std::to_wstring(i));\n            if(fs::create_directory(run)){reserved=true;break;}\n        }\n        if(!reserved)throw std::runtime_error(\"Cannot reserve playtest output\");\n        m_playBuildMap=source;m_playBuildOutput=run/L\"package\";m_playBuildDll=dll;\n        m_playBuildGeneration=m_pMapManagerAccessor->GetCollisionOverlayGeneration();\n        m_physicsBridge.Reset();\n        std::string error;\n        if(!AmphyEditor::StartMapCompiler(source,source/L\"collision-bindings.json\",m_playBuildOutput,error,&m_playBuildProcess,true)){\n            LogBoxf(\"[ERROR] Playtest compiler: %s\",error.c_str());return;\n        }\n        TraceError(\"[INFO] Playtest compiling: %s\",run.string().c_str());\n    } catch(const std::exception& e){LogBoxf(\"[ERROR] Prepare playtest: %s\",e.what());}\n}\n\nvoid CSceneMap::PollPlaytestBuild()\n{\n    if(!m_playBuildProcess)return;\n    const DWORD wait=WaitForSingleObject(m_playBuildProcess,0);\n    if(wait==WAIT_TIMEOUT)return;\n    DWORD code=1;\n    const bool success=wait==WAIT_OBJECT_0 && GetExitCodeProcess(m_playBuildProcess,&code) && code==0;\n    CloseHandle(m_playBuildProcess);m_playBuildProcess=nullptr;\n    try {\n        namespace fs=std::filesystem;\n        if(!success){\n            LogBoxf(\"[ERROR] Playtest build failed. Inspect %s\", (m_playBuildOutput.parent_path()/L\"playtest.log\").string().c_str());return;\n        }\n        if(!m_pMapManagerAccessor->IsMapReady()||!m_pMapManagerAccessor->IsAbsoluteObjectZ()||\n           m_playBuildGeneration!=m_pMapManagerAccessor->GetCollisionOverlayGeneration()||\n           fs::canonical(fs::absolute(m_pMapAccessor->GetName()))!=m_playBuildMap){\n            LogBox(\"[INFO] Map changed during build; click Playtest again.\");return;\n        }\n        const auto scene=m_playBuildOutput/L\"client\"/m_playBuildMap.filename()/L\"map.amphycol\";\n        std::string error;\n        if(!m_physicsBridge.Open(m_playBuildDll,scene,m_pMapAccessor->GetName(),error,m_playBuildMap)){\n            LogBoxf(\"[ERROR] Playtest scene verification: %s\",error.c_str());return;\n        }\n        if(!m_physicsBridge.PlayAvailable()){\n            m_physicsBridge.Reset();LogBox(\"[ERROR] W8 bridge unavailable.\");return;\n        }\n        m_physicsGeneration=m_playBuildGeneration;\n        StartPreparedPlaytest();\n    } catch(const std::exception& e){m_physicsBridge.Reset();LogBoxf(\"[ERROR] Playtest activation: %s\",e.what());}\n}\n\nvoid CSceneMap::StartPreparedPlaytest()\n{\n    if(!ms_Camera)return;"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "    const float origin[]={target.x,-target.y,target.z+250.0f};\n    const float delta[]={0,0,-2000.0f};\n    StartPlaytestRay(origin,delta);",
    "new": "    // The usual camera target may be far below a freshly created flat terrain.\n    // Prefer the target's floor; when far below terrain use the terrain height.\n    short width=0,height=0;\n    m_pMapAccessor->GetTerrainCount(&width,&height);\n    if(width<=0||height<=0)return;\n    const float x=(std::max)(100.0f,(std::min)(float(width)*25600.0f-100.0f,target.x));\n    const float y=(std::max)(100.0f,(std::min)(float(height)*25600.0f-100.0f,-target.y));\n    const float terrain=m_pMapManagerAccessor->GetHeight(x,y);\n    const float floor=std::isfinite(terrain)?(std::max)(target.z,terrain):target.z;\n    const float origin[]={x,y,floor+250.0f};\n    const float delta[]={0,0,-2000.0f};\n    StartPlaytestRay(origin,delta);"
  },
  {
    "path": "Scene/SceneMap.cpp",
    "old": "CSceneMap::~CSceneMap()\n{",
    "new": "CSceneMap::~CSceneMap()\n{\n    // A detached compiler can finish its unique local package, but cannot activate it.\n    if(m_playBuildProcess)CloseHandle(m_playBuildProcess);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Start Jolt playtest\",PlayStart,canPlay);",
    "new": "            button(scene->PlaytestPreparing()?\"Preparing Jolt scene...\":\"Compile & start Jolt playtest\",PlayStart,\n                inMap&&map->IsAbsoluteObjectZ()&&!scene->PlaytestPreparing());\n            if(scene->PlaytestPreparing())ImGui::TextWrapped(\"Compiling saved map. Changes during build invalidate the request.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            if(!scene->PlaytestAvailable())ImGui::TextDisabled(\"Load the new W8 bridge DLL\");",
    "new": "            if(!map->IsAbsoluteObjectZ())ImGui::TextDisabled(\"Create a Jolt map to playtest\");\n            else if(!scene->PlaytestAvailable())ImGui::TextDisabled(\"Playtest will load the configured W8 bridge\");"
  }
];
const rootArg=process.argv[2];if(!rootArg)throw Error('Usage: node tools/install-one-click-playtest.js <AC_work-editor-test>');
const root=fs.realpathSync(rootArg);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use test checkout only');
const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
const originals=new Map(),changes=new Map();
for(const e of edits){
 const p=path.join(editor,e.path);
 if(!originals.has(p)){const b=fs.readFileSync(p);originals.set(p,b);changes.set(p,b.toString('latin1'));}
 let s=changes.get(p),crlf=s.includes('\r\n'),a=e.old,b=e.new;
 // Files modified by old installer can contain mixed line endings.
 const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(escape(a),'g'),already=new RegExp(escape(b));
 const m=[...s.matchAll(old)];
 if(already.test(s))continue;
 if(m.length!==1)throw Error('Missing/ambiguous W8 anchor in '+e.path+': '+a.slice(0,100));
 b=b.replace(/\r?\n/g,crlf?'\r\n':'\n');
 changes.set(p,s.slice(0,m[0].index)+b+s.slice(m[0].index+m[0][0].length));
}
const backup=fs.mkdtempSync(path.join(root,'amphy-one-click-playtest-backup-'));
const manifest=[];
for(const [p,b] of originals){const dest=path.join(backup,String(manifest.length)+'.bak');fs.writeFileSync(dest,b);manifest.push({path:p,backup:dest});}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [p,s] of changes)fs.writeFileSync(p,Buffer.from(s,'latin1'));}
catch(e){for(const [p,b] of originals)fs.writeFileSync(p,b);throw e;}
console.log('[OK] One-click Jolt playtest installed; backup '+backup);
console.log('Build new native bridge and full Debug x64 editor. Keep old EXE and DLL.');
