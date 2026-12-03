// GPL-3.0. Pin runtime tools for MAIN without changing legacy launches.
// The existing staged W9 helper is amended in place, never restaged.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const rel='metin2_client/Srcs/Client/WorldEditor/DataCtrl/MapCompilerLauncher.h';
const old=String.raw`inline std::filesystem::path ToolPath(const wchar_t* file,const wchar_t* legacyEnv=nullptr)
{
    const auto root=EditorRoot();
    std::error_code ec;
    if(!root.empty()){
        const auto candidate=root/L"tools"/file;
        if(std::filesystem::is_regular_file(candidate,ec))return candidate;
    }
    return legacyEnv?EnvPath(legacyEnv):std::filesystem::path{};
}`;
const next=String.raw`inline std::filesystem::path ToolPath(const wchar_t* file,const wchar_t* legacyEnv=nullptr)
{
    // MAIN launch pins the entire tool set; never fall back to older tools.
    const auto pinned=EnvPath(L"AMPHY_EDITOR_TOOLS_ROOT");
    std::error_code ec;
    if(!pinned.empty()){
        if(!pinned.is_absolute()||!std::filesystem::is_directory(pinned,ec))return {};
        if(legacyEnv){
            const auto configured=EnvPath(legacyEnv);
            if(!configured.empty()){
                return configured.is_absolute()&&std::filesystem::is_regular_file(configured,ec)?
                       configured:std::filesystem::path{};
            }
        }
        const auto candidate=pinned/file;
        return std::filesystem::is_regular_file(candidate,ec)?candidate:std::filesystem::path{};
    }
    const auto root=EditorRoot();
    if(!root.empty()){
        const auto candidate=root/L"tools"/file;
        if(std::filesystem::is_regular_file(candidate,ec))return candidate;
    }
    return legacyEnv?EnvPath(legacyEnv):std::filesystem::path{};
}`;
function patch(source){return patchText(source,{path:rel,old,new:next});}
function main(){
 const [arg,flag,...rest]=process.argv.slice(2);
 if(!arg||(flag&&flag!=='--check')||rest.length)throw Error('Usage: node tools/install-main-tool-routing.js AC_work-editor-test [--check]');
 const root=fs.realpathSync(arg);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const requested=path.join(root,...rel.split('/'));
 const file=fs.realpathSync(requested),inside=path.relative(root,file);
 if(inside.startsWith('..')||path.isAbsolute(inside)||fs.lstatSync(requested).isSymbolicLink()||!fs.statSync(file).isFile())throw Error('Unsafe launcher source');
 const original=fs.readFileSync(file,'latin1'),result=patch(original);
 if(flag==='--check'){console.log('MAIN tool routing preflight OK; update needed: '+(result!==original));return;}
 if(result===original){console.log('MAIN tool routing already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-main-routing-backup-'));
 const saved=path.join(backup,'MapCompilerLauncher.h');
 fs.writeFileSync(saved,original,{encoding:'latin1',flag:'wx'});
 if(fs.readFileSync(saved,'latin1')!==original||fs.readFileSync(file,'latin1')!==original)throw Error('Backup/source verification failed; no write');
 try{
    fs.writeFileSync(file,result,'latin1');
    if(fs.readFileSync(file,'latin1')!==result)throw Error('Launcher write verification failed');
 }catch(error){fs.writeFileSync(file,original,'latin1');throw error;}
 console.log('MAIN tool routing installed; backup: '+backup);
}
if(require.main===module)try{main();}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={patch,old,next};
