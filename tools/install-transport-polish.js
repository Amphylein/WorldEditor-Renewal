// GPL-3.0. Additive upgrade after W14B, preserving all other overlays.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const prefix='metin2_client/Srcs/Client/WorldEditor/';
const files={
 ui:prefix+'ModernUI/ModernUI.cpp',
 scene:prefix+'Scene/SceneMap.cpp',
 visual:prefix+'DataCtrl/TransportRouteVisual.h',
 heading:prefix+'DataCtrl/TransportRouteHeading.h',
 save:prefix+'DataCtrl/TransportRoutePolish.h'
};
const headerNames={ [files.heading]:'TransportRouteHeading.h',[files.save]:'TransportRoutePolish.h' };
const edits=[
 [files.ui,'#include "../DataCtrl/TransportRouteVisual.h"','#include "../DataCtrl/TransportRouteVisual.h"\n#include "../DataCtrl/TransportRoutePolish.h"'],
 [files.ui,'ImGui::DragFloat("Visual yaw",&draft.visualYaw','ImGui::DragFloat("Yaw correction",&draft.visualYaw'],
 [files.ui,'                if(ImGui::Button("Export new JSON")){', '                if(ImGui::Button("Save transport")){'],
 [files.ui,String.raw`                    std::string json;
                    const DWORD attr=GetFileAttributesA(mapName.c_str());
                    if(!Json(draft,json,error))transportStatus=error;
                    else if(attr==INVALID_FILE_ATTRIBUTES||!(attr&FILE_ATTRIBUTE_DIRECTORY)||(attr&FILE_ATTRIBUTE_REPARSE_POINT))
                        transportStatus="Map folder missing or linked. Export refused.";
                    else{
                        const auto filename=mapName+"/transport-"+std::to_string(draft.id)+".draft.json";
                        AmphyEditor::SafeFileOutput out{std::filesystem::path(filename)};
                        auto* file=out.Get();
                        if(file&&fwrite(json.data(),1,json.size(),file)==json.size()&&out.Commit(false))
                            transportStatus="Saved new draft: "+filename;
                        else transportStatus="Export failed or file already exists. Existing files are unchanged.";
                    }`,String.raw`                    // W14B replace by transport ID, previous contents backed up.
                    std::string filename;
                    if(SaveDraft(draft,filename,error))
                        transportStatus="Saved draft: "+filename;
                    else transportStatus=error;`],
 [files.visual,'#include "TransportRouteDraft.h"','#include "TransportRouteDraft.h"\n#include "TransportRouteHeading.h"'],
 [files.visual,'    bool attempted=false;','    bool attempted=false,hasHeading=false;\n    float lastHeading=0;'],
 [files.visual,'crc=0;attempted=false;}','crc=0;attempted=false;hasHeading=false;lastHeading=0;}'],
 [files.visual,'Point center,VisualPhase phase,double manualTime,bool manual,std::string& error)','Point center,VisualPhase phase,float routeHeading,double manualTime,bool manual,std::string& error)'],
 [files.visual,'        instance->SetRotation(d.visualYaw);',String.raw`        // Hold the most recent travel heading during a loop's initial dwell.
        // On other stops use the incoming leg, and on a scrub use the ruler.
        if(!hasHeading||phase.moving||phase.arrived||!manual||!d.playing){
            lastHeading=routeHeading;hasHeading=true;
        }
        instance->SetRotation(lastHeading+d.visualYaw);`],
 [files.scene,'    auto phase=PreviewPhase(d,d.preview);','    auto phase=PreviewPhase(d,d.preview);\n    float routeHeading=PreviewYaw(d,d.preview);'],
 [files.scene,'        if(segment>=d.stops.size()){ClearRouteVisual();return;}','        if(segment>=d.stops.size()){ClearRouteVisual();return;}\n        routeHeading=RouteYaw(d,segment,moving!=0,arrived!=0);'],
 [files.scene,'m_routeVisual->Render(d,center,phase,d.animationPreview,!m_playActive,m_routeVisualStatus);','m_routeVisual->Render(d,center,phase,routeHeading,d.animationPreview,!m_playActive,m_routeVisualStatus);']
];
function patchFiles(source){
 const out={...source};
 for(const [p,old,neu] of edits){
    if(typeof out[p]!=='string')throw Error('Missing W14B source: '+p);
    out[p]=patchText(out[p],{path:p,old,new:neu});
 }
 return out;
}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-transport-polish.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const inputs={},original={},absolute={};
 for(const p of Object.values(files)){
    const target=path.join(root,p),dir=fs.realpathSync(path.dirname(target)),rel=path.relative(root,dir);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Path escapes checkout: '+p);
    absolute[p]=path.join(dir,path.basename(target));
    if(fs.existsSync(absolute[p])){
       if(fs.lstatSync(absolute[p]).isSymbolicLink())throw Error('Linked file refused: '+p);
       original[p]=fs.readFileSync(absolute[p]);inputs[p]=original[p].toString('latin1');
    }else if(!headerNames[p])throw Error('Missing installed W14B source: '+p);
 }
 const output=patchFiles(inputs);
 for(const [p,name] of Object.entries(headerNames)){
    const source=fs.readFileSync(path.join(__dirname,'..','ui',name));
    if(original[p]&&!original[p].equals(source))throw Error('Unexpected existing header, preserve local edits: '+p);
    output[p]=source.toString('latin1');
 }
 const changed=Object.keys(output).filter(p=>!original[p]||output[p]!==inputs[p]);
 if(process.argv.includes('--check')){console.log('Transport polish preflight OK: '+changed.length+' files');return;}
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-transport-polish-backup-'));
 for(const p of changed)if(original[p]){
    const dest=path.join(backup,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,original[p]);
    if(!fs.readFileSync(dest).equals(original[p]))throw Error('Backup verification failed: '+p);
 }
 for(const p of changed)if(original[p]?!fs.readFileSync(absolute[p]).equals(original[p]):fs.existsSync(absolute[p]))
    throw Error('Source changed during preflight: '+p);
 const attempted=[];
 try{
    for(const p of changed){
       attempted.push(p);fs.writeFileSync(absolute[p],output[p],{encoding:'latin1',flag:original[p]?'w':'wx'});
       if(fs.readFileSync(absolute[p],'latin1')!==output[p])throw Error('Write verification failed: '+p);
    }
 }catch(e){
    for(const p of attempted)if(original[p])fs.writeFileSync(absolute[p],original[p]);else if(fs.existsSync(absolute[p]))fs.unlinkSync(absolute[p]);
    throw e;
 }
 console.log('Transport polish installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={files,edits,patchFiles};
