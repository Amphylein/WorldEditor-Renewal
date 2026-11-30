// GPL-3.0. Test actual source patch anchors and reversible staging without SDKs.
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const editor='/AC_work-editor-test/metin2_client/Srcs/Client/WorldEditor';
const backup='/AC_work-editor-test/amphy-modern-ui-backup';
const vendor=['imgui.h','imgui_internal.h','imconfig.h','imstb_rectpack.h','imstb_textedit.h','imstb_truetype.h','imgui.cpp','imgui_draw.cpp','imgui_tables.cpp','imgui_widgets.cpp','backends/imgui_impl_dx9.h','backends/imgui_impl_dx9.cpp','backends/imgui_impl_win32.h','backends/imgui_impl_win32.cpp','LICENSE.txt'];
const source=['WorldEditorView.h','WorldEditorView.cpp','WorldEditor.cpp','MainFrm.h','MainFrm.cpp','Scene/SceneMap.h','ToolBar/ToolBar256.cpp','WorldEditor.vcxproj'];
const pin='3912b3d9a9c1b3f17431aebafd86d2f40ee6e59c';
function fixture(revision=pin){
 const files=new Map(),dirs=new Set(['/AC_work-editor-test','/imgui']);
 for(const p of source){let b=fs.readFileSync(path.join(root,'ClientSource','WorldEditor',p));if(p.endsWith('vcxproj'))b=Buffer.from(b.toString('latin1').replaceAll("'Debug|Win32'","'Debug|x64'"),'latin1');files.set(editor+'/'+p,b)}
 for(const p of ['ModernUI.h','ModernUI.cpp','ViewHooks.inc','FrameHooks.inc','SceneHooks.inc'])files.set('/repo/ui/'+p,fs.readFileSync(path.join(root,'ui',p)));
 for(const p of vendor)files.set('/imgui/'+p,Buffer.from('fixture '+p));
 const original=new Map([...files].map(([p,b])=>[p,Buffer.from(b)]));
 const mock={
  realpathSync:p=>p,existsSync:p=>files.has(p)||dirs.has(p),
  readFileSync:(p,e)=>{if(!files.has(p))throw Error('Missing '+p);return e?files.get(p).toString(e):Buffer.from(files.get(p))},
  writeFileSync:(p,b)=>files.set(p,Buffer.from(b)),mkdirSync:p=>dirs.add(p),copyFileSync:(a,b)=>{if(!files.has(a))throw Error('Missing '+a);files.set(b,Buffer.from(files.get(a)))},
  unlinkSync:p=>files.delete(p),renameSync:(a,b)=>{for(const [p,data] of [...files])if(p.startsWith(a+'/')){files.delete(p);files.set(b+p.slice(a.length),data)}dirs.delete(a);dirs.add(b)}
 };
 const modules={'node:fs':mock,'node:path':path.posix,'node:crypto':crypto,'node:child_process':{execFileSync:(exe,args)=>args.includes('rev-parse')?revision+'\n':''}};
 function run(name,args){vm.runInNewContext(fs.readFileSync(path.join(root,'tools',name),'utf8'),{require:n=>modules[n],process:{argv:['node',name,...args]},__dirname:'/repo/tools',Buffer,console:{log(){}}})}
 return {files,original,run,install:()=>run('install-modern-ui.js',['/AC_work-editor-test','/imgui']),restore:()=>run('restore-modern-ui.js',['/AC_work-editor-test'])};
}
test('real editor anchors, pinned vendor staging, exact byte restore',()=>{
 const f=fixture();f.install();
 const m=JSON.parse(f.files.get(backup+'/manifest.json').toString());
 assert.equal(m.length,25);
 const view=f.files.get(editor+'/WorldEditorView.cpp').toString('latin1');
 assert.match(view,/AmphyUI::Render/);assert.match(view,/AmphyUI::BeforeReset/);
 assert.match(f.files.get(editor+'/ToolBar/ToolBar256.cpp').toString('latin1'),/reinterpret_cast<UINT_PTR>\(hbmImageWell\)/);
 assert.match(f.files.get(editor+'/WorldEditor.vcxproj').toString('latin1'),/ModernUI\\imgui\\backends\\imgui_impl_dx9.cpp/);
 f.restore();
 for(const [p,b] of f.original)assert.deepEqual(f.files.get(p),b);
 for(const p of vendor)assert.equal(f.files.has(editor+'/ModernUI/imgui/'+p),false);
});
test('wrong ImGui pin rejected before edits',()=>{
 const f=fixture('wrong');assert.throws(f.install,/Wrong ImGui revision/);
 for(const [p,b] of f.original)assert.deepEqual(f.files.get(p),b);
});
test('repeated install refused and modified source not overwritten by restore',()=>{
 const f=fixture();f.install();assert.throws(f.install,/Already installed/);
 f.files.set(editor+'/MainFrm.cpp',Buffer.from('other local edit'));assert.throws(f.restore,/Changed after install/);
 assert.equal(f.files.get(editor+'/MainFrm.cpp').toString(),'other local edit');
});
test('changed source anchor rejected before writing anything',()=>{
 const f=fixture();const p=editor+'/WorldEditorView.cpp';f.files.set(p,Buffer.from(f.files.get(p).toString('latin1').replace('m_Screen.End();','changed anchor')));
 assert.throws(f.install,/Missing\/ambiguous anchor/);assert.equal(f.files.has(backup+'/manifest.json'),false);
});
