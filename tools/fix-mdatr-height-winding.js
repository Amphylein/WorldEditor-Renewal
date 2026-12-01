// GPL-3.0. Legacy MDATR height winding fix for isolated editor checkout.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-mdatr-height-winding.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "M2PhysicsLib/src/MdatrReader.cpp",
    "old": "    totalVertices += vertexCount;",
    "neu": "    // Legacy MDATR GetHeight accepts both windings. Jolt's one-sided\n    // ground queries require upward-facing triangles in the local Z-up basis.\n    // Change indices only, preserving authored heights, positions and roles.\n    for (std::uint32_t j = 0; j < vertexCount; j += 3) {\n      const auto &a = shape.vertices[j];\n      const auto &b = shape.vertices[j + 1];\n      const auto &c = shape.vertices[j + 2];\n      const double ux = double(b.x) - a.x, uy = double(b.y) - a.y;\n      const double vx = double(c.x) - a.x, vy = double(c.y) - a.y;\n      if (ux * vy - uy * vx < 0.0) {\n        shape.indices[j + 1] = j + 2;\n        shape.indices[j + 2] = j + 1;\n      }\n    }\n    totalVertices += vertexCount;"
  },
  {
    "p": "M2PhysicsLib/tests/AmphyColTests.cpp",
    "old": "  auto badMdatr = mdatr;",
    "neu": "  // Legacy height meshes may have opposite winding after mirroring.\n  // Reverse the first of the two synthetic floor triangles in the input.\n  auto mirroredMdatr = mdatr;\n  const std::size_t secondVertex = mirroredMdatr.size() - 5 * 3 * sizeof(float);\n  const std::size_t thirdVertex = secondVertex + 3 * sizeof(float);\n  for (std::size_t byte = 0; byte < 3 * sizeof(float); ++byte) {\n    const auto temp = mirroredMdatr[secondVertex + byte];\n    mirroredMdatr[secondVertex + byte] = mirroredMdatr[thirdVertex + byte];\n    mirroredMdatr[thirdVertex + byte] = temp;\n  }\n  Scene mirrored;\n  Check(ConvertMdatr(mirroredMdatr, \"mirrored\", mirrored, report, &error),\n        \"mirrored MDATR conversion failed\");\n  const auto &floor = mirrored.assets[0].shapes[1];\n  Check(floor.flags == Ground && floor.vertices.size() == 6 &&\n        floor.indices == std::vector<std::uint32_t>{0,2,1,3,4,5},\n        \"legacy height winding was not normalized selectively\");\n  Check(floor.vertices[1].y == 100.0f && floor.vertices[2].y == -100.0f,\n        \"normalization modified original vertices\");\n  auto badMdatr = mdatr;"
  }
];
const patch=function patch(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)return s;
 if(!a.length&&b.length===1)return s;
 if(a.length!==1||b.length)throw Error('Missing/ambiguous MDATR anchor '+e.p);
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const changes=[];
for(const e of edits){
 const file=path.join(root,e.p),original=fs.readFileSync(file);
 const source=original.toString('latin1'),updated=patch(source,e);
 if(updated!==source)changes.push({file,original,updated});
}
if(!changes.length){console.log('[OK] MDATR height winding fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-mdatr-winding-backup-'));
const manifest=[];
for(const c of changes){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,c.original);manifest.push({path:c.file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const c of changes)fs.writeFileSync(c.file,Buffer.from(c.updated,'latin1'));}
catch(e){for(const c of changes)fs.writeFileSync(c.file,c.original);throw e;}
console.log('[OK] MDATR height winding fix installed; backup '+backup);
console.log('Rebuild AmphyColTool and run EditorAmphyCol test. Existing assets unchanged.');
