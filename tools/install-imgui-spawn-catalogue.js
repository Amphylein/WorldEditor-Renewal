// GPL-3.0. W9 monster catalogue and spawn draft overview.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "DataCtrl/NonPlayerCharacterInfo.h",
    "old": "DWORD\t\t\t\tGetNonPlayerCount();",
    "new": "DWORD\t\t\t\tGetNonPlayerCount();\n        // One-pass snapshots for the ImGui catalogue; no legacy index traversal.\n        template<class Visitor> void VisitEditorMobs(Visitor&& visit) const {\n            for(const auto& entry:m_NonPlayerDataMap)\n                if(entry.second)visit(entry.first,*entry.second);\n        }\n        template<class Visitor> void VisitEditorGroups(Visitor&& visit) const {\n            for(const auto& entry:m_NPCGroupDataMap)\n                if(entry.second)visit(entry.first,*entry.second);\n        }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include <string>",
    "new": "#include <string>\n#include \"DataCtrl/NonPlayerCharacterInfo.h\"\n#include <climits>"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "void spawnEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){",
    "new": "struct RegenCatalogueEntry {\n    int vnum=0;\n    std::string name,details,search;\n};\nstd::array<std::vector<RegenCatalogueEntry>,2> regenCatalogue;\nbool regenCatalogueReady=false;\nImGuiTextFilter regenCatalogueFilter;\nstd::string regenCatalogueText(const char* data,size_t capacity){\n    const auto length=strnlen_s(data,capacity);\n    if(!length)return {};\n    const auto n=static_cast<int>(length);\n    if(MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,data,n,nullptr,0)>0)return std::string(data,length);\n    const int wideCount=MultiByteToWideChar(CP_ACP,0,data,n,nullptr,0);\n    if(wideCount<=0)return \"(invalid name)\";\n    std::wstring wide(static_cast<size_t>(wideCount),L'\\0');\n    if(!MultiByteToWideChar(CP_ACP,0,data,n,wide.data(),wideCount))return \"(invalid name)\";\n    const int count=WideCharToMultiByte(CP_UTF8,0,wide.data(),wideCount,nullptr,0,nullptr,nullptr);\n    if(count<=0)return \"(invalid name)\";\n    std::string result(static_cast<size_t>(count),'\\0');\n    if(!WideCharToMultiByte(CP_UTF8,0,wide.data(),wideCount,result.data(),count,nullptr,nullptr))return \"(invalid name)\";\n    return result;\n}\nvoid refreshRegenCatalogue(){\n    for(auto& entries:regenCatalogue)entries.clear();\n    auto& data=CNonPlayerCharacterInfo::Instance();\n    auto add=[&](unsigned kind,DWORD id,std::string name,std::string details){\n        if(!id||id>0x7ffffffful||regenCatalogue[kind].size()>=100000)return;\n        if(name.empty())name=\"Unnamed\";\n        const auto search=std::to_string(id)+\" \"+name+\" \"+details;\n        regenCatalogue[kind].push_back({static_cast<int>(id),std::move(name),std::move(details),search});\n    };\n    data.VisitEditorMobs([&](DWORD id,const auto& mob){\n        std::string name=regenCatalogueText(mob.szLocaleName,sizeof(mob.szLocaleName));\n        if(name.empty())name=regenCatalogueText(mob.szName,sizeof(mob.szName));\n        add(0,id,std::move(name),\"Level \"+std::to_string(mob.abLevelRange[0])+\"-\"+std::to_string(mob.abLevelRange[1])+\n            \" | type \"+std::to_string(mob.bType)+\" | rank \"+std::to_string(mob.bRank));\n    });\n    data.VisitEditorGroups([&](DWORD id,const auto& group){\n        add(1,id,regenCatalogueText(group.m_szName,sizeof(group.m_szName)),\n            \"Leader \"+std::to_string(group.m_dwLeaderID)+\" | followers \"+std::to_string(group.m_FollowerIDVector.size()));\n    });\n    regenCatalogueReady=true;\n}\nconst RegenCatalogueEntry* findRegenCatalogue(int kind,int vnum){\n    if(kind<0||kind>1)return nullptr;\n    const auto& entries=regenCatalogue[static_cast<size_t>(kind)];\n    const auto it=std::lower_bound(entries.begin(),entries.end(),vnum,\n        [](const RegenCatalogueEntry& entry,int id){return entry.vnum<id;});\n    return it!=entries.end()&&it->vnum==vnum?&*it:nullptr;\n}\nvoid regenCataloguePanel(SpawnRecord& record){\n    if(!regenCatalogueReady)refreshRegenCatalogue();\n    if(record.type==2){\n        ImGui::TextDisabled(\"Group-group catalogue is not loaded by the current editor. Enter its ID manually.\");return;\n    }\n    if(record.type<0||record.type>1)return;\n    const auto& entries=regenCatalogue[static_cast<size_t>(record.type)];\n    if(const auto* found=findRegenCatalogue(record.type,record.vnum))\n        ImGui::TextWrapped(\"Selected: %s (%s)\",found->name.c_str(),found->details.c_str());\n    else if(record.vnum>0)ImGui::TextWrapped(\"VNUM %d is not in the loaded catalogue. Verify it against server data.\",record.vnum);\n    if(ImGui::Button(\"Refresh monster catalogue\"))refreshRegenCatalogue();\n    if(!ImGui::CollapsingHeader(\"Choose from monster / group catalogue\",ImGuiTreeNodeFlags_DefaultOpen))return;\n    regenCatalogueFilter.Draw(\"Search name or VNUM\");\n    ImGui::TextDisabled(\"%zu loaded entries (limit 100,000)\",entries.size());\n    std::vector<size_t> visible;\n    visible.reserve(entries.size());\n    for(size_t i=0;i<entries.size();++i)\n        if(regenCatalogueFilter.PassFilter(entries[i].search.c_str()))visible.push_back(i);\n    if(ImGui::BeginChild(\"##regenCatalogue\",ImVec2(0,145),ImGuiChildFlags_Borders)){\n        ImGuiListClipper clip;clip.Begin(static_cast<int>(visible.size()));\n        while(clip.Step())for(int i=clip.DisplayStart;i<clip.DisplayEnd;++i){\n            const auto& entry=entries[visible[static_cast<size_t>(i)]];\n            const auto caption=std::to_string(entry.vnum)+\"  \"+entry.name;\n            ImGui::PushID(entry.vnum);\n            if(ImGui::Selectable(caption.c_str(),record.vnum==entry.vnum))record.vnum=entry.vnum;\n            if(ImGui::IsItemHovered())ImGui::SetTooltip(\"%s\",entry.details.c_str());\n            ImGui::PopID();\n        }\n    }\n    ImGui::EndChild();\n}\nvoid regenDraftMap(CMapOutdoorAccessor* outdoor,const SpawnDocument& document,int& selected,SpawnRecord& draft,bool editing){\n    if(!ImGui::CollapsingHeader(\"Spawn map overview\",ImGuiTreeNodeFlags_DefaultOpen))return;\n    short sx=0,sy=0;outdoor->GetTerrainCount(&sx,&sy);\n    const double width=double(sx)*CTerrainImpl::XSIZE*CTerrainImpl::CELLSCALE_IN_METER;\n    const double height=double(sy)*CTerrainImpl::YSIZE*CTerrainImpl::CELLSCALE_IN_METER;\n    if(width<=0||height<=0)return;\n    const double available=(std::max)(100.f,ImGui::GetContentRegionAvail().x);\n    const double scale=(std::min)(available/width,240.0/height);\n    const ImVec2 origin=ImGui::GetCursorScreenPos();\n    const ImVec2 size(static_cast<float>(width*scale),static_cast<float>(height*scale));\n    ImGui::InvisibleButton(\"##regenMapOverview\",size);\n    const bool clicked=ImGui::IsItemClicked(ImGuiMouseButton_Left);\n    const ImVec2 mouse=ImGui::GetMousePos();\n    auto* draw=ImGui::GetWindowDrawList();\n    const ImVec2 end(origin.x+size.x,origin.y+size.y);\n    draw->AddRectFilled(origin,end,IM_COL32(29,36,43,255));\n    draw->PushClipRect(origin,end,true);\n    auto point=[&](double x,double y){return ImVec2(origin.x+static_cast<float>(x*scale),origin.y+static_cast<float>(y*scale));};\n    for(int x=1;x<sx;++x)draw->AddLine(point(width*x/sx,0),point(width*x/sx,height),IM_COL32(83,92,102,150));\n    for(int y=1;y<sy;++y)draw->AddLine(point(0,height*y/sy),point(width,height*y/sy),IM_COL32(83,92,102,150));\n    auto marker=[&](const SpawnRecord& r,bool active){\n        if(r.x<0||r.y<0||r.x>=width||r.y>=height||r.rx<0||r.ry<0)return;\n        const auto color=active?IM_COL32(255,199,83,255):r.type==0?IM_COL32(111,201,133,200):r.type==1?IM_COL32(103,173,244,200):IM_COL32(199,133,255,200);\n        const auto a=point(double(r.x)-r.rx,double(r.y)-r.ry),b=point(double(r.x)+r.rx,double(r.y)+r.ry);\n        if(r.rx||r.ry)draw->AddRect(a,b,color,0.f,0,active?2.f:1.f);\n        draw->AddCircleFilled(point(r.x,r.y),active?4.f:2.5f,color);\n    };\n    int nearest=-1;float best=64.f;\n    unsigned drawn=0;\n    for(size_t i=0;i<document.lines.size();++i){\n        const auto& line=document.lines[i];\n        if(!line.editable||line.removed)continue;\n        if(drawn++>=5000)break;\n        const auto& r=line.record;marker(r,static_cast<int>(i)==selected&&!editing);\n        const auto p=point(r.x,r.y);\n        const float dx=mouse.x-p.x,dy=mouse.y-p.y,distance=dx*dx+dy*dy;\n        if(r.x>=0&&r.y>=0&&r.x<width&&r.y<height&&distance<best){best=distance;nearest=static_cast<int>(i);}\n    }\n    if(editing)marker(draft,true);\n    draw->PopClipRect();\n    draw->AddRect(origin,end,IM_COL32(107,117,129,255));\n    if(clicked){\n        if(editing){\n            draft.x=static_cast<int>((std::max)(0.0,(std::min)(width-1.0,(mouse.x-origin.x)/scale)));\n            draft.y=static_cast<int>((std::max)(0.0,(std::min)(height-1.0,(mouse.y-origin.y)/scale)));\n        }else if(nearest>=0)selected=nearest;\n    }\n    ImGui::TextDisabled(\"Sector grid (not terrain imagery). Click a marker to select; while editing, click to set its center.\");\n    if(drawn>5000)ImGui::TextDisabled(\"Preview capped at 5,000 markers. All rows remain in the table.\");\n}\nvoid spawnEditor(CMapManagerAccessor* map,CSceneMap* scene,bool inMap){"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::Text(\"%zu editable records | %zu preserved lines | %zu removed\",editable,opaque,removed);",
    "new": "            ImGui::Text(\"%zu editable records | %zu preserved lines | %zu removed\",editable,opaque,removed);\n            const int oldSelection=spawnSelected;\n            regenDraftMap(outdoor,spawnDocument,spawnSelected,spawnRecord,spawnEditing);\n            if(oldSelection!=spawnSelected)spawnRemoveConfirmed=false;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                ImGui::InputInt(\"VNUM\",&r.vnum);",
    "new": "                ImGui::InputInt(\"VNUM\",&r.vnum);\n                regenCataloguePanel(r);"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "    spawnOpen=false;spawnFocus=false;regenDraftPending=false;spawnLoaded=false;spawnDiscard=false;spawnRemoveConfirmed=false;spawnEditing=false;spawnSelected=-1;spawnDocument={};pendingRegenDraft={};spawnStatus.clear();",
    "new": "    spawnOpen=false;spawnFocus=false;regenDraftPending=false;spawnLoaded=false;spawnDiscard=false;spawnRemoveConfirmed=false;spawnEditing=false;spawnSelected=-1;spawnDocument={};pendingRegenDraft={};spawnStatus.clear();\n    regenCatalogueReady=false;for(auto& entries:regenCatalogue)entries.clear();regenCatalogueFilter.Clear();"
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
        throw Error('Usage: node tools/install-imgui-spawn-catalogue.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-spawn-catalogue-backup-'))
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
    if(!sources['ModernUI/ModernUI.cpp'].includes('regenDraftPending')||
        !sources['ModernUI/ModernUI.cpp'].includes('spawnEditor(map,scene,inMap);'))
        throw Error('Install the corrected W9 spawn draft installer first');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui spawn catalogue already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-spawn-catalogue-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui spawn catalogue installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
