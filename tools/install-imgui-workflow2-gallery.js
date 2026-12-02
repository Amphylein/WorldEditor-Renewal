// GPL-3.0. Apply to the isolated editor checkout after modern input,
// object transforms, gizmo, live physics and the current playtest overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "#include <filesystem>",
    "new": "#include <filesystem>\n#include <array>\n#include <map>"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "inline DWORD Selected(){return crc;}",
    "new": "// Value-owned, bounded wireframe thumbnail cache. Never retain Granny pointers.\nstruct BrowserThumbnail {\n    std::string property;\n    std::vector<std::array<float,6>> triangles2d;\n    unsigned long long serial=0;\n};\ninline std::map<DWORD,BrowserThumbnail> browserThumbnails;\ninline unsigned long long browserSerial=0;\ninline size_t previewVertices=0,previewFaces=0,previewMeshes=0;\ninline D3DXVECTOR3 previewExtent(0,0,0);\ninline void ResetPreviewStats(){\n    previewVertices=previewFaces=previewMeshes=0;previewExtent=D3DXVECTOR3(0,0,0);\n}\ninline void ClearBrowserThumbnails(){browserThumbnails.clear();browserSerial=0;}\ninline void RememberBrowserThumbnail(){\n    if(!crc||triangles.empty()||!std::isfinite(radius)||radius<1.f)return;\n    BrowserThumbnail entry;entry.property=name;entry.serial=++browserSerial;\n    constexpr size_t limit=160;\n    const auto stride=(std::max)(size_t(1),(triangles.size()+limit-1)/limit);\n    const auto project=[](const D3DXVECTOR3& v){\n        const auto q=(v-center)/radius;\n        return ImVec2(q.x*.796f-q.y*.605f,-(q.x*.263f+q.y*.346f+q.z*.901f));\n    };\n    for(size_t i=0;i<triangles.size()&&entry.triangles2d.size()<limit;i+=stride){\n        const auto& t=triangles[i];const auto a=project(t.a),b=project(t.b),c=project(t.c);\n        entry.triangles2d.push_back({a.x,a.y,b.x,b.y,c.x,c.y});\n    }\n    if(!browserThumbnails.count(crc)&&browserThumbnails.size()>=256){\n        const auto oldest=std::min_element(browserThumbnails.begin(),browserThumbnails.end(),\n            [](const auto& a,const auto& b){return a.second.serial<b.second.serial;});\n        if(oldest!=browserThumbnails.end())browserThumbnails.erase(oldest);\n    }\n    browserThumbnails[crc]=std::move(entry);\n}\ninline bool DrawBrowserThumbnail(DWORD id,const std::string& property,ImDrawList* draw,ImVec2 a,ImVec2 b){\n    const auto it=browserThumbnails.find(id);\n    if(it==browserThumbnails.end()||it->second.property!=property)return false;\n    const float scale=(std::min)(b.x-a.x,b.y-a.y)*.43f;\n    const ImVec2 origin((a.x+b.x)*.5f,(a.y+b.y)*.5f);\n    const auto p=[&](float x,float y){return ImVec2(origin.x+x*scale,origin.y+y*scale);};\n    draw->PushClipRect(a,b,true);\n    for(const auto& t:it->second.triangles2d){\n        const ImVec2 v[]={p(t[0],t[1]),p(t[2],t[3]),p(t[4],t[5])};\n        draw->AddTriangleFilled(v[0],v[1],v[2],IM_COL32(92,149,190,40));\n        draw->AddTriangle(v[0],v[1],v[2],IM_COL32(166,205,232,140));\n    }\n    draw->PopClipRect();return true;\n}\ninline DWORD Selected(){return crc;}"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "inline void ResetMeshPreview(){\n    triangles.clear();",
    "new": "inline void ResetMeshPreview(){\n    ResetPreviewStats();\n    triangles.clear();"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "inline void LoadMesh(){\n    AmphyEditorDiag::Phase(\"asset preview load\");",
    "new": "inline void LoadMesh(){\n    ResetPreviewStats();browserThumbnails.erase(crc);\n    AmphyEditorDiag::Phase(\"asset preview load\");"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "                const size_t count=indices.size()/3,remaining=limit-triangles.size();",
    "new": "                ++previewMeshes;\n                const size_t count=indices.size()/3,remaining=limit-triangles.size();"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "        if(!triangles.empty()){\n            center=(lo+hi)*.5f;const D3DXVECTOR3 span=hi-lo;radius=(std::max)(1.0f,D3DXVec3Length(&span)*.5f);",
    "new": "        if(!triangles.empty()){\n            center=(lo+hi)*.5f;const D3DXVECTOR3 span=hi-lo;radius=(std::max)(1.0f,D3DXVec3Length(&span)*.5f);\n            previewExtent=span;previewVertices=usedVertices;previewFaces=usedIndices/3;"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "    AmphyEditorDiag::Log(\"ASSET\",\"Preview END crc=%lu triangles=%zu status=%s\",static_cast<unsigned long>(crc),triangles.size(),meshStatus.c_str());",
    "new": "    if(!triangles.empty())RememberBrowserThumbnail();else ResetPreviewStats();\n    AmphyEditorDiag::Log(\"ASSET\",\"Preview END crc=%lu triangles=%zu status=%s\",static_cast<unsigned long>(crc),triangles.size(),meshStatus.c_str());"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "inline void Shutdown(){if(job){CloseHandle(job);job=nullptr;}triangles.clear();crc=0;reloadCRC=0;open=false;}",
    "new": "inline void Shutdown(){if(job){CloseHandle(job);job=nullptr;}triangles.clear();ClearBrowserThumbnails();ResetPreviewStats();crc=0;reloadCRC=0;open=false;}"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "    if(ImGui::Begin(\"Asset Preview\",&open,ImGuiWindowFlags_NoDocking)){",
    "new": "    if(ImGui::Begin(\"Asset Preview\",&open)){"
  },
  {
    "path": "ModernUI/AssetPreview.h",
    "old": "        MeshWidget();",
    "new": "        MeshWidget();\n        if(!triangles.empty()){\n            ImGui::Text(\"Decoded meshes: %zu | vertices: %zu | faces: %zu\",previewMeshes,previewVertices,previewFaces);\n            ImGui::Text(\"Sample bounds: %.1f x %.1f x %.1f cm\",previewExtent.x,previewExtent.y,previewExtent.z);\n            ImGui::TextDisabled(\"Raw preview statistics; bounded decode may omit geometry.\");\n        }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void theme(HWND hwnd) {",
    "new": "bool workspaceConsoleOpen=false,workspaceConsoleAuto=true,workspaceConsoleDirty=true;\nbool workspaceAssetGrid=false;\nfloat workspaceTileWidth=150.f;\nint workspaceConsoleLevel=0;\nchar workspaceConsoleSearch[160]{};\nstd::vector<std::string> workspaceConsoleLines;\nstd::string workspaceConsoleStatus;\ndouble workspaceConsoleNext=0;\nvoid refreshWorkspaceConsole(){\n    workspaceConsoleLines.clear();workspaceConsoleStatus.clear();\n    if(!AmphyEditorDiag::Enabled()||!AmphyEditorDiag::current[0]){\n        workspaceConsoleStatus=\"Editor diagnostics are not active.\";return;\n    }\n    HANDLE file=::CreateFileW(AmphyEditorDiag::current,GENERIC_READ,\n        FILE_SHARE_READ|FILE_SHARE_WRITE|FILE_SHARE_DELETE,nullptr,OPEN_EXISTING,\n        FILE_ATTRIBUTE_NORMAL,nullptr);\n    if(file==INVALID_HANDLE_VALUE){workspaceConsoleStatus=\"Unable to read current editor log.\";return;}\n    struct Guard{HANDLE h;~Guard(){::CloseHandle(h);}} guard{file};\n    LARGE_INTEGER size{},start{};\n    constexpr LONGLONG cap=256*1024;\n    if(!::GetFileSizeEx(file,&size)||size.QuadPart<0){workspaceConsoleStatus=\"Log size unavailable.\";return;}\n    start.QuadPart=(std::max)(0LL,size.QuadPart-cap);\n    if(!::SetFilePointerEx(file,start,nullptr,FILE_BEGIN)){workspaceConsoleStatus=\"Log seek failed.\";return;}\n    std::string bytes(static_cast<size_t>(size.QuadPart-start.QuadPart),'\\0');\n    DWORD got=0;\n    if(!bytes.empty()&&!::ReadFile(file,bytes.data(),static_cast<DWORD>(bytes.size()),&got,nullptr)){\n        workspaceConsoleStatus=\"Log read failed.\";return;\n    }\n    bytes.resize(got);\n    size_t pos=0;\n    if(start.QuadPart){const auto end=bytes.find('\\n');if(end==std::string::npos)return;pos=end+1;}\n    while(pos<bytes.size()){\n        const auto end=bytes.find('\\n',pos);\n        if(end==std::string::npos)break; // last record may still be written\n        auto line=bytes.substr(pos,end-pos);\n        if(!line.empty()&&line.back()=='\\r')line.pop_back();\n        for(char& c:line)if(c=='\\0')c='?';\n        workspaceConsoleLines.push_back(std::move(line));pos=end+1;\n    }\n    if(workspaceConsoleLines.size()>2000)\n        workspaceConsoleLines.erase(workspaceConsoleLines.begin(),workspaceConsoleLines.end()-2000);\n    workspaceConsoleStatus=std::to_string(workspaceConsoleLines.size())+\" recent log entries (256 KiB / 2,000 line limit).\";\n}\nint workspaceLogSeverity(const std::string& line){\n    if(contains(line,\"[ERROR]\")||contains(line,\"failed\")||contains(line,\"exception\")||contains(line,\"rejected\"))return 2;\n    if(contains(line,\"warn\"))return 1;\n    return 0;\n}\nvoid drawWorkspaceConsole(){\n    if(!workspaceConsoleOpen)return;\n    if(ImGui::Begin(\"Editor console\",&workspaceConsoleOpen)){\n        panelRect();\n        const double now=ImGui::GetTime();\n        if(ImGui::Button(\"Refresh##editorConsole\"))workspaceConsoleDirty=true;\n        ImGui::SameLine();ImGui::Checkbox(\"Auto refresh\",&workspaceConsoleAuto);\n        if(workspaceConsoleDirty||(workspaceConsoleAuto&&now>=workspaceConsoleNext)){\n            refreshWorkspaceConsole();workspaceConsoleNext=now+1.;workspaceConsoleDirty=false;\n        }\n        const char* levels[]={\"All entries\",\"Warnings / errors\",\"Errors / failures\"};\n        ImGui::Combo(\"Filter level\",&workspaceConsoleLevel,levels,3);\n        ImGui::InputTextWithHint(\"##consoleSearch\",\"Search log text\",workspaceConsoleSearch,sizeof(workspaceConsoleSearch));\n        std::vector<size_t> visible;visible.reserve(workspaceConsoleLines.size());\n        for(size_t i=0;i<workspaceConsoleLines.size();++i){\n            const auto& line=workspaceConsoleLines[i];\n            if(workspaceLogSeverity(line)>=workspaceConsoleLevel&&contains(line,workspaceConsoleSearch))visible.push_back(i);\n        }\n        if(ImGui::Button(\"Copy filtered log\")){\n            std::string copy;\n            for(auto i:visible){copy+=workspaceConsoleLines[i];copy+='\\n';}\n            ImGui::SetClipboardText(copy.c_str());\n        }\n        ImGui::SameLine();ImGui::TextDisabled(\"%zu visible\",visible.size());\n        if(!workspaceConsoleStatus.empty())ImGui::TextWrapped(\"%s\",workspaceConsoleStatus.c_str());\n        ImGui::TextDisabled(\"Severity filters use message keywords, not structured engine severity.\");\n        if(ImGui::BeginChild(\"##consoleLines\",ImVec2(0,0),ImGuiChildFlags_Borders,ImGuiWindowFlags_HorizontalScrollbar)){\n            ImGuiListClipper clip;clip.Begin(static_cast<int>(visible.size()));\n            while(clip.Step())for(int k=clip.DisplayStart;k<clip.DisplayEnd;++k){\n                const auto& line=workspaceConsoleLines[visible[static_cast<size_t>(k)]];\n                const int severity=workspaceLogSeverity(line);\n                if(severity)ImGui::PushStyleColor(ImGuiCol_Text,severity==2?ImVec4(1,.52f,.45f,1):ImVec4(1,.78f,.35f,1));\n                ImGui::TextUnformatted(line.c_str());\n                if(severity)ImGui::PopStyleColor();\n            }\n        }\n        ImGui::EndChild();\n    }\n    ImGui::End();\n}\nvoid drawWorkspaceAssetGrid(const std::vector<const Asset*>& matches,bool allowed){\n    const float tileHeight=workspaceTileWidth*.78f+ImGui::GetTextLineHeightWithSpacing()*2.f;\n    const int columns=(std::max)(1,(std::min)(8,int(ImGui::GetContentRegionAvail().x/workspaceTileWidth)));\n    const int rows=static_cast<int>((matches.size()+columns-1)/columns);\n    if(!ImGui::BeginTable(\"##assetGallery\",columns,ImGuiTableFlags_SizingStretchSame|ImGuiTableFlags_ScrollY,\n        ImVec2(0,360)))return;\n    ImGuiListClipper clip;clip.Begin(rows);\n    while(clip.Step())for(int row=clip.DisplayStart;row<clip.DisplayEnd;++row){\n        ImGui::TableNextRow(0,tileHeight);\n        for(int col=0;col<columns;++col){\n            const size_t index=static_cast<size_t>(row)*columns+col;\n            if(index>=matches.size())break;\n            ImGui::TableSetColumnIndex(col);\n            const auto& asset=*matches[index];\n            ImGui::PushID(static_cast<int>(asset.crc));\n            const bool activated=ImGui::Selectable(\"##assetTile\",AssetPreview::Selected()==asset.crc,\n                ImGuiSelectableFlags_AllowDoubleClick,ImVec2(0,tileHeight));\n            if(activated){\n                AssetPreview::Select(asset.crc,asset.name);\n                if(allowed&&ImGui::IsMouseDoubleClicked(ImGuiMouseButton_Left)){\n                    workspaceRememberAsset(asset.crc);post(ChooseAsset,static_cast<LPARAM>(asset.crc));\n                }\n            }\n            const auto a=ImGui::GetItemRectMin(),b=ImGui::GetItemRectMax();\n            auto* draw=ImGui::GetWindowDrawList();\n            const float line=ImGui::GetTextLineHeightWithSpacing();\n            const ImVec2 top(a.x+4,a.y+4),bottom(b.x-4,b.y-2*line);\n            draw->AddRectFilled(top,bottom,IM_COL32(27,34,43,255),4.f);\n            if(!AssetPreview::DrawBrowserThumbnail(asset.crc,asset.name,draw,top,bottom)){\n                const auto dot=asset.name.find_last_of('.');\n                const auto type=dot==std::string::npos?std::string(\"Asset\"):asset.name.substr(dot+1);\n                const auto size=ImGui::CalcTextSize(type.c_str());\n                draw->AddText(ImVec2((top.x+bottom.x-size.x)*.5f,(top.y+bottom.y-size.y)*.5f),\n                    IM_COL32(175,186,202,255),type.c_str());\n            }\n            draw->PushClipRect(a,b,true);\n            const auto slash=asset.name.find_last_of(\"/\\\\\");\n            draw->AddText(ImVec2(a.x+5,b.y-2*line+2),ImGui::GetColorU32(ImGuiCol_Text),\n                asset.name.c_str()+(slash==std::string::npos?0:slash+1));\n            const auto caption=(workspaceFavorites.count(asset.crc)?std::string(\"* \"):std::string{})+std::to_string(asset.crc);\n            draw->AddText(ImVec2(a.x+5,b.y-line),ImGui::GetColorU32(ImGuiCol_TextDisabled),caption.c_str());\n            draw->PopClipRect();\n            if(ImGui::IsItemHovered())ImGui::SetTooltip(\"%s\",asset.name.c_str());\n            ImGui::PopID();\n        }\n    }\n    ImGui::EndTable();\n}\nvoid theme(HWND hwnd) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        workspaceSettings();\n        ImGui::TextDisabled(\"Amphy  |  DX9Ex\");",
    "new": "        workspaceSettings();\n        if(ImGui::BeginMenu(\"Tools\")){\n            if(ImGui::MenuItem(\"Editor console\",nullptr,workspaceConsoleOpen)){\n                workspaceConsoleOpen=!workspaceConsoleOpen;workspaceConsoleDirty=true;\n            }\n            ImGui::EndMenu();\n        }\n        ImGui::TextDisabled(\"Amphy  |  DX9Ex\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGui::DockBuilderDockWindow(\"Build and diagnostics\",bottom);",
    "new": "        ImGui::DockBuilderDockWindow(\"Build and diagnostics\",bottom);\n        ImGui::DockBuilderDockWindow(\"Editor console\",bottom);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        workspaceAssetControls(ready&&inMap&&scene&&!scene->PlaytestPreparing(),assets);",
    "new": "        workspaceAssetControls(ready&&inMap&&scene&&!scene->PlaytestPreparing(),assets);\n        ImGui::Checkbox(\"Thumbnail grid\",&workspaceAssetGrid);\n        if(workspaceAssetGrid)ImGui::SliderFloat(\"Tile width\",&workspaceTileWidth,100.f,240.f,\"%.0f\");\n        if(ImGui::Button(\"Clear thumbnail cache\"))AssetPreview::ClearBrowserThumbnails();\n        if(workspaceAssetGrid)ImGui::TextDisabled(\"Wire thumbnails appear after a successful model preview; no bulk GR2 decode.\");"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        if(assetRefresh||ImGui::Button(\"Refresh catalogue\")){frame.ModernCollectAssets(assets);assetRefresh=false;}",
    "new": "        if(assetRefresh||ImGui::Button(\"Refresh catalogue\")){frame.ModernCollectAssets(assets);assetRefresh=false;AssetPreview::ClearBrowserThumbnails();}"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        ImGuiListClipper clip;clip.Begin(static_cast<int>(matches.size()));\n        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i) {",
    "new": "        if(workspaceAssetGrid)drawWorkspaceAssetGrid(matches,ready&&inMap&&scene&&!scene->PlaytestPreparing());\n        else{\n        ImGuiListClipper clip;clip.Begin(static_cast<int>(matches.size()));\n        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i) {"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::PopID();\n        }\n    } ImGui::End();\n    AssetPreview::Draw(panelRect,ready&&inMap&&!scene->PlaytestPreparing());",
    "new": "            ImGui::PopID();\n        }\n        }\n    } ImGui::End();\n    drawWorkspaceConsole();\n    AssetPreview::Draw(panelRect,ready&&inMap&&!scene->PlaytestPreparing());"
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-imgui-workflow2-gallery.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(editor,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 if(!sources['ModernUI/ModernUI.cpp'].includes('workspaceAssetControls(')||
    !sources['ModernUI/AssetPreview.h'].includes('CopyPreviewGeometry('))
  throw Error('Install corrected workflow2 and the asset preview crash fix first');
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Workflow gallery preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-workflow2-gallery-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Workflow gallery installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
