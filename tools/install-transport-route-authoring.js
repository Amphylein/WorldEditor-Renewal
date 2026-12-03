// GPL-3.0. Additive transport route authoring overlay for the staged editor.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const header=path.join(__dirname,'..','ui','TransportRouteDraft.h');
const draftUi=String.raw`
    if(inMap&&ready&&scene&&map->IsAbsoluteObjectZ()){
        using namespace AmphyEditor::TransportDraft;
        auto& draft=Current();
        const auto mapName=map->GetMapOutdoorRef().GetName();
        if(draft.map!=mapName){draft=Draft{};draft.map=mapName;}
        static std::string transportStatus;
        static std::string statusMap;
        if(statusMap!=mapName){transportStatus.clear();statusMap=mapName;}
        if(!playing){
            ImGui::SetNextWindowSize(ImVec2(430,440),ImGuiCond_FirstUseEver);
            if(ImGui::Begin("Transport Routes - Draft")){
                panelRect();
                ImGui::TextWrapped("Draft route and optional M9 test deck. No GR2 model binding yet.");
                ImGui::Checkbox("Physical deck in Playtest",&draft.physical);
                ImGui::DragFloat3("Deck half extents (cm)",draft.halfExtentsCm.data(),5.f);
                if(draft.physical)ImGui::TextWrapped("Prototype: use clear route, <=1200 cm/s. Spawn at first XYZ + half-height Z; no native elevator in loaded sectors.");
                ImGui::InputInt("Map index",&draft.mapIndex);
                ImGui::InputInt("Transport ID",&draft.id);
                ImGui::BeginDisabled(draft.id<=0||!PlainMap(mapName));
                if(ImGui::Button("Load saved draft ID")){
                    const auto filename=mapName+"/transport-"+std::to_string(draft.id)+".draft.json";
                    const DWORD dirAttr=GetFileAttributesA(mapName.c_str());
                    const DWORD attr=GetFileAttributesA(filename.c_str());
                    if(dirAttr==INVALID_FILE_ATTRIBUTES||!(dirAttr&FILE_ATTRIBUTE_DIRECTORY)||(dirAttr&FILE_ATTRIBUTE_REPARSE_POINT)||
                       attr==INVALID_FILE_ATTRIBUTES||(attr&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT)))
                        transportStatus="Saved draft not found or linked path refused.";
                    else{
                        std::ifstream input(filename,std::ios::binary);
                        std::string json(262145,'\0');
                        input.read(json.data(),static_cast<std::streamsize>(json.size()));
                        const auto length=input.gcount();
                        if(input.bad()||length<=0||length>262144)transportStatus="Draft read failed or exceeds size limit.";
                        else{
                            json.resize(static_cast<size_t>(length));Draft next;std::string error;
                            if(!ReadJson(json,mapName,next,error))transportStatus=error;
                            else if(next.id!=draft.id)transportStatus="Draft ID does not match filename.";
                            else{draft=std::move(next);transportStatus="Draft loaded. Enable physical deck explicitly to test.";}
                        }
                    }
                }
                ImGui::EndDisabled();
                ImGui::InputScalar("Model property CRC",ImGuiDataType_U32,&draft.propertyCrc,nullptr,nullptr,"%08X",ImGuiInputTextFlags_CharsHexadecimal);
                ImGui::Combo("Type",&draft.kind,"Airship\0Ship\0Elevator\0Platform\0Flight\0");
                bool changed=ImGui::DragFloat("Speed (cm/s)",&draft.speed,10.f,1.f,100000.f,"%.1f",ImGuiSliderFlags_AlwaysClamp);
                changed=ImGui::Checkbox("Loop",&draft.loop)||changed;
                ImGui::SameLine();ImGui::Checkbox("Show route",&draft.visible);
                ImGui::BeginDisabled(draft.stops.size()>=128);
                if(ImGui::Button("Add at cursor")){
                    const auto v=scene->GetMouseMapIntersect();
                    if(Finite({v.x,-v.y,v.z})){
                        draft.stops.push_back({{v.x,-v.y,v.z},0.f,false});changed=true;
                    }else transportStatus="Cursor coordinates invalid.";
                }
                ImGui::SameLine();
                if(ImGui::Button("Add waypoint")){
                    Point p=draft.stops.empty()?Point{0,0,0}:draft.stops.back().xyz;
                    p[0]+=1000.f;draft.stops.push_back({p,0.f,false});changed=true;
                }
                ImGui::EndDisabled();
                if(ImGui::BeginChild("TransportWaypoints",ImVec2(0,200),true)){
                    for(size_t i=0;i<draft.stops.size();++i){
                        ImGui::PushID(static_cast<int>(i));
                        auto& stop=draft.stops[i];
                        ImGui::Text("Waypoint %u",static_cast<unsigned>(i+1));
                        ImGui::SameLine();
                        const bool remove=ImGui::SmallButton("Remove");
                        changed=ImGui::DragFloat3("XYZ (cm)",stop.xyz.data(),10.f)||changed;
                        changed=ImGui::DragFloat("Hold (s)",&stop.dwell,.5f,0.f,86400.f,"%.1f",ImGuiSliderFlags_AlwaysClamp)||changed;
                        changed=ImGui::Checkbox("Boarding allowed",&stop.boarding)||changed;
                        ImGui::PopID();
                        if(remove){draft.stops.erase(draft.stops.begin()+i);changed=true;break;}
                    }
                }
                ImGui::EndChild();
                if(changed){draft.playing=false;draft.preview=0;}
                std::string error;
                const bool valid=Validate(draft,error);
                if(!valid)ImGui::TextWrapped("%s",error.c_str());
                ImGui::BeginDisabled(!valid);
                if(valid){
                    const double duration=Duration(draft);
                    ImGui::Text("Route duration: %.2f seconds",duration);
                    float progress=static_cast<float>(draft.preview/duration);
                    if(ImGui::SliderFloat("Timeline",&progress,0.f,1.f,"%.3f")){
                        draft.preview=duration*progress;draft.playing=false;
                    }
                    if(ImGui::Button(draft.playing?"Pause preview":"Play preview"))draft.playing=!draft.playing;
                    ImGui::SameLine();
                    if(ImGui::Button("Reset preview")){draft.preview=0;draft.playing=false;}
                }
                if(ImGui::Button("Copy draft JSON")){
                    std::string json;if(Json(draft,json,error)){ImGui::SetClipboardText(json.c_str());transportStatus="Draft copied.";}
                }
                ImGui::SameLine();
                if(ImGui::Button("Export new JSON")){
                    std::string json;
                    const DWORD attr=GetFileAttributesA(mapName.c_str());
                    if(!Json(draft,json,error))transportStatus=error;
                    else if(attr==INVALID_FILE_ATTRIBUTES||!(attr&FILE_ATTRIBUTE_DIRECTORY)||(attr&FILE_ATTRIBUTE_REPARSE_POINT))
                        transportStatus="Map folder missing or linked. Export refused.";
                    else{
                        const auto filename=mapName+"/transport-"+std::to_string(draft.id)+".draft.json";
                        AmphyEditor::SafeFileOutput out(std::filesystem::path(filename));
                        auto* file=out.Get();
                        if(file&&fwrite(json.data(),1,json.size(),file)==json.size()&&out.Commit(false))
                            transportStatus="Saved new draft: "+filename;
                        else transportStatus="Export failed or file already exists. Existing files are unchanged.";
                    }
                }
                ImGui::EndDisabled();
                if(!transportStatus.empty())ImGui::TextWrapped("%s",transportStatus.c_str());
            }
            ImGui::End();
        }
        // Preview persists in the map viewport, including while walking in Playtest.
        std::string error;
        if(draft.playing&&!(playing&&draft.physical)&&Validate(draft,error)){
            const double duration=Duration(draft);
            const double dt=ImGui::GetIO().DeltaTime;
            if(std::isfinite(dt)&&dt>0&&dt<=.25)draft.preview+=dt;
            if(draft.preview>=duration){
                if(draft.loop)draft.preview=std::fmod(draft.preview,duration);
                else{draft.preview=duration;draft.playing=false;}
            }
        }
    }
`;
const draftRender=String.raw`
    {
        using namespace AmphyEditor::TransportDraft;
        const auto& d=Current();
        if((d.visible||(m_playActive&&d.physical))&&m_pMapManagerAccessor&&m_pMapManagerAccessor->IsMapReady()&&m_pMapManagerAccessor->IsAbsoluteObjectZ()&&
           d.map==m_pMapManagerAccessor->GetMapOutdoorRef().GetName()){
            auto line=[&](Point a,Point b){
                if(Finite(a)&&Finite(b))RenderLine3d(a[0],-a[1],a[2],b[0],-b[1],b[2]);
            };
            auto mark=[&](Point p,float r){
                line({p[0]-r,p[1],p[2]},{p[0]+r,p[1],p[2]});
                line({p[0],p[1]-r,p[2]},{p[0],p[1]+r,p[2]});
                line({p[0],p[1],p[2]-r},{p[0],p[1],p[2]+r});
            };
            STATEMANAGER.SaveTransform(D3DTS_WORLD,&GetIdentityMatrix());
            SetColorOperation();
            STATEMANAGER.SaveRenderState(D3DRS_ZENABLE,TRUE);
            STATEMANAGER.SaveRenderState(D3DRS_LIGHTING,FALSE);
            STATEMANAGER.SaveRenderState(D3DRS_FOGENABLE,FALSE);
            SetDiffuseColor(.2f,.8f,1.f);
            if(d.visible)for(size_t i=0;i<d.stops.size();++i){
                mark(d.stops[i].xyz,80.f);
                if(i)line(d.stops[i-1].xyz,d.stops[i].xyz);
            }
            if(d.visible&&d.loop&&d.stops.size()>1)line(d.stops.back().xyz,d.stops.front().xyz);
            std::string error;
            if(Validate(d,error)){
                SetDiffuseColor(1.f,.8f,.15f);
                Point center=Sample(d,d.preview);
                if(m_playActive&&d.physical){
                    if(m_physicsBridge.RoutePosition(center.data())){
                        // Wireframe top and bottom at the actual Jolt snapshot.
                        const auto& h=d.halfExtentsCm;
                        Point corners[8];
                        for(unsigned i=0;i<8;++i)corners[i]={
                            center[0]+((i&1)?h[0]:-h[0]),
                            center[1]+((i&2)?h[1]:-h[1]),
                            center[2]+((i&4)?h[2]:-h[2])};
                        for(unsigned i=0;i<8;++i)for(unsigned bit=1;bit<=4;bit*=2)
                            if(!(i&bit))line(corners[i],corners[i|bit]);
                        mark(center,160.f);
                    }
                }else if(d.visible)mark(center,160.f);
            }
            SetDiffuseColor(1.f,1.f,1.f);
            STATEMANAGER.RestoreRenderState(D3DRS_FOGENABLE);
            STATEMANAGER.RestoreRenderState(D3DRS_LIGHTING);
            STATEMANAGER.RestoreRenderState(D3DRS_ZENABLE);
            STATEMANAGER.RestoreTransform(D3DTS_WORLD);
        }
    }
`;
const edits=[
 {path:'ModernUI/ModernUI.cpp',old:'#include "ModernUI.h"',new:'#include "ModernUI.h"\n#include "../DataCtrl/TransportRouteDraft.h"\n#include "../DataCtrl/SafeFileOutput.h"\n#include <fstream>'},
 {path:'ModernUI/ModernUI.cpp',old:'    layout();\n',new:'    layout();\n'+draftUi.replace('out(std::filesystem::path(filename));','out{std::filesystem::path(filename)};')},
 {path:'Scene/SceneMap.cpp',old:'#include "StdAfx.h"',new:'#include "StdAfx.h"\n#include "../DataCtrl/TransportRouteDraft.h"'},
 {path:'Scene/SceneMap.cpp',old:'CEffectInstance::ResetRenderingEffectCount();',new:'// W14 transport route overlay\n'+draftRender+'\tCEffectInstance::ResetRenderingEffectCount();',renderHook:true}
];
// Match exact text while allowing LF/CRLF independently on each line.
function regexFor(value){return new RegExp(value.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/[{}]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n'),'g');}
function patchFiles(source){
    const out={...source};
    for(const e of edits){
        const s=out[e.path];
        if(typeof s!=='string')throw Error('Missing '+e.path);
        const done=[...s.matchAll(regexFor(e.new))];
        if(done.length===1)continue;
        if(done.length)throw Error('Duplicate installed block: '+e.path);
        if(e.renderHook&&s.includes('const auto& d=Current();'))
            throw Error('Older transport render overlay already present. Restore its installer backup before upgrading.');
        const hits=[...s.matchAll(regexFor(e.old))];
        if(hits.length!==1)throw Error('Missing or ambiguous anchor: '+e.path+' '+e.old+' ('+hits.length+' matches)');
        const m=hits[0];
        if(e.renderHook){
            const start=s.lastIndexOf('void CSceneMap::OnRender (',m.index);
            const compact=s.lastIndexOf('void CSceneMap::OnRender(',m.index);
            const renderStart=Math.max(start,compact);
            const renderEnd=renderStart<0?-1:s.indexOf('void CSceneMap::OnRenderUI',renderStart);
            if(renderStart<0||renderEnd<0||m.index>=renderEnd)
                throw Error('Transport hook is not inside the expected map render function.');
        }
        const eol=m[0].includes('\r\n')||(!m[0].includes('\n')&&s.includes('\r\n'))?'\r\n':'\n';
        out[e.path]=s.slice(0,m.index)+e.new.replace(/\r?\n/g,eol)+s.slice(m.index+m[0].length);
    }
    return out;
}
function main(){
    if(!process.argv[2])throw Error('Usage: node tools/install-transport-route-authoring.js <AC_work-editor-test> [--check]');
    const root=fs.realpathSync(process.argv[2]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    const editor=path.join(root,'metin2_client','Srcs','Client','WorldEditor');
    const originals={},files={};
    for(const e of edits){
        const file=fs.realpathSync(path.join(editor,e.path)),rel=path.relative(root,file);
        if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Source escapes checkout');
        files[e.path]=file;originals[e.path]=fs.readFileSync(file,'latin1');
    }
    const headerDir=fs.realpathSync(path.join(editor,'DataCtrl'));
    const rel=path.relative(root,headerDir);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Header directory escapes checkout');
    const dest=path.join(headerDir,'TransportRouteDraft.h'),bytes=fs.readFileSync(header);
    if(fs.existsSync(dest)){
        if(fs.lstatSync(dest).isSymbolicLink()||!fs.readFileSync(dest).equals(bytes))
            throw Error('Different transport header already installed. Restore or review manually.');
    }
    const out=patchFiles(originals);
    const changed=Object.keys(out).filter(p=>out[p]!==originals[p]);
    const addHeader=!fs.existsSync(dest);
    if(process.argv.includes('--check')){console.log('Transport draft preflight OK; '+changed.length+' source files, header new='+addHeader);return;}
    if(!changed.length&&!addHeader){console.log('Already installed');return;}
    const backup=fs.mkdtempSync(path.join(root,'.amphy-transport-draft-backup-'));
    for(const p of changed){
        const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,originals[p],'latin1');
        if(fs.readFileSync(target,'latin1')!==originals[p])throw Error('Backup verification failed');
    }
    for(const p of changed)if(fs.readFileSync(files[p],'latin1')!==originals[p])throw Error('Source changed during preflight');
    const attempted=[];let created=false;
    try{
        if(addHeader){fs.writeFileSync(dest,bytes,{flag:'wx'});created=true;}
        for(const p of changed){attempted.push(p);fs.writeFileSync(files[p],out[p],'latin1');if(fs.readFileSync(files[p],'latin1')!==out[p])throw Error('Write verification failed');}
    }catch(error){
        for(const p of attempted)fs.writeFileSync(files[p],originals[p],'latin1');
        if(created)fs.unlinkSync(dest);
        throw error;
    }
    console.log('Transport authoring installed; source backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
