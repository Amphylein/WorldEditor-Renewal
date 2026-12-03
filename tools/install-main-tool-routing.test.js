'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {patch,old,next}=require('./install-main-tool-routing');
test('real W9 launcher helper matches, retains the legacy path',()=>{
 const source=fs.readFileSync(path.join(__dirname,'install-asset-workspace.js'),'utf8');
 // The W9 installer embeds the exact helper as a JSON string.
 const line=source.split('\n').find(l=>l.includes('inline std::filesystem::path ToolPath'));
 assert.ok(line);
 const value=JSON.parse(line.slice(line.indexOf(':')+1).trim().replace(/,$/,''));
 assert.ok(value.includes(old));
 const after=patch(value);
 assert.ok(after.includes(next));assert.equal(after.replace(next,old),value);
 assert.equal(patch(after),after);
});
test('pinned root never uses legacy fallback inside its block',()=>{
 const block=next.slice(next.indexOf('if(!pinned.empty())'),next.indexOf('const auto root=EditorRoot()'));
 assert.ok(block.includes('return {};'));
 assert.ok(block.includes('configured.is_absolute()'));
 assert.ok(!block.includes('root/L"tools"'));
});
test('mixed line endings, absent and duplicated hook',()=>{
 for(const value of [old.replace(/\n/g,'\r\n'),old.replace(/\n/g,(_,i)=>i%2?'\r\n':'\n')]){
  const after=patch(value);assert.ok(after.includes('AMPHY_EDITOR_TOOLS_ROOT'));
  assert.equal(patch(after),after);
 }
 assert.throws(()=>patch('no helper'),/anchor/);
 assert.throws(()=>patch(old+'\n'+old),/anchor/);
});
