#!/usr/bin/env node
// GPL-3.0. Compile a saved WorldEditor map into a new local test package.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {settings,sectorName,objects,decodeAttr,treeValues,heights,seam,mapRotation,placementPlan,encodeScaleToken,SECTOR}=require('./map-compile-core');
const {fingerprint}=require('./map-input-fingerprint');
const run=promisify(execFile);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const isInside=(root,file)=>{const r=path.relative(root,file);return r===''||(!path.isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+path.sep));};
async function plain(file,limit){
 const st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size>limit)throw Error('Missing, oversized or non-regular input: '+file);
 const b=await fs.readFile(file);if(b.length!==st.size)throw Error('Input changed: '+file);return b;
}
async function scan(dir,root,records){
 for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const file=path.join(dir,e.name);
  if(e.isSymbolicLink())throw Error('Symlink in map: '+file);
  if(e.isDirectory())await scan(file,root,records);
  else if(e.isFile()){
   if(records.size>=10000)throw Error('Too many map files');
   records.set(path.relative(root,file),digest(await plain(file,128*1024*1024)));
  }else throw Error('Unsupported map entry: '+file);
 }
}
async function verifyMap(root,expected){
 const actual=new Map();await scan(root,root,actual);
 if(actual.size!==expected.size||[...expected].some(([k,v])=>actual.get(k)!==v))throw Error('Map changed during compilation; save and retry');
}
async function copySnapshot(root,dest){
 const records=new Map();await scan(root,root,records);
 await fs.mkdir(dest,{recursive:true});
 for(const [rel,hash] of records){
  const b=await plain(path.join(root,rel),128*1024*1024);
  if(digest(b)!==hash)throw Error('Source changed during snapshot');
  const target=path.join(dest,rel);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,b,{flag:'wx'});
 }
 await verifyMap(root,records);return records;
}
function validateBindings(config){
 if(config?.version!==1||!['legacy-painted','3d-painted'].includes(config.attributePolicy)||!config.assets||Array.isArray(config.assets)||typeof config.assets!=='object')throw Error('Invalid asset bindings; explicit attributePolicy required');
 if(config.attributePolicy!=='3d-painted')throw Error('This compiler builds 3D test maps only; legacy export remains unchanged');
 if(config.unresolved!==undefined&&(!Array.isArray(config.unresolved)||config.unresolved.length))throw Error('Resolve every unresolved property and remove the unresolved catalogue before compile');
 for(const [key,value] of Object.entries(config.assets)){
  if(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>4294967295||!value||typeof value!=='object')throw Error('Invalid CRC binding');
  if(value.allowUniformScale!==undefined&&typeof value.allowUniformScale!=='boolean')throw Error('Invalid allowUniformScale binding');
  if(value.nonColliding===true){
   if(value.collision!==undefined||typeof value.reason!=='string'||!value.reason.trim())throw Error('Noncolliding asset requires an explicit reason and no collision');
  }else if(typeof value.collision!=='string'||!value.collision.toLowerCase().endsWith('.amphycol')||!['render','map-local'].includes(value.basis))throw Error('Asset requires .amphycol path and explicit basis');
 }
 return config;
}
async function prepare(root,bindings,configDir,stage,{allowObjectScale=false}={}){
 const mode=(await plain(path.join(root,'amphy-editor-mode.txt'),128)).toString('utf8').trim();
 if(mode!=='absolute-z-v1')throw Error('Explicit absolute-z-v1 map marker required');
 const mapName=path.basename(root);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(mapName))throw Error('Map directory needs a valid internal map name');
 const settingBytes=await plain(path.join(root,'Setting.txt'),1024*1024);
 const s=settings(settingBytes.toString('utf8')),grids=[],attrs=[],placed=[],assetIds=new Map(),assets=[],skips=new Map();
 let allObjects=0,scaledObjects=0;
 const liveRows=[];
 for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++){
  const name=sectorName(x,y),dir=path.join(root,name),id=y*s.width+x+1;
  const grid=heights(await plain(path.join(dir,'height.raw'),131*131*2),s.heightScale);
  if(x)seam(grids[id-2],grid,'x');
  if(y)seam(grids[id-s.width-1],grid,'y');
  grids.push(grid);await fs.writeFile(path.join(stage,'terrain-'+id+'.f32'),Buffer.from(grid.buffer),{flag:'wx'});
  attrs.push(decodeAttr(await plain(path.join(dir,'attr.atr'),65542)));
  const entries=objects((await plain(path.join(dir,'AreaData.txt'),16*1024*1024)).toString('utf8'),{allowObjectScale});
  allObjects+=entries.length;if(allObjects>100000)throw Error('Too many placed objects');
  for(const item of entries){
   if(item.x<0||item.x>=s.width*SECTOR||-item.y<0||-item.y>=s.height*SECTOR)throw Error('Object outside map: '+item.crc);
   const binding=bindings.assets[String(item.crc)];
   if(!binding)throw Error('Missing collision decision for property CRC '+item.crc+' in '+name);
   const scale=item.scale??1;
   if(scale!==1){
    if(binding.allowUniformScale!==true)throw Error('Scaled property requires explicit building-only allowUniformScale binding: '+item.crc);
    scaledObjects++;
   }
   if(binding.nonColliding===true){skips.set(item.crc,(skips.get(item.crc)||0)+1);continue;}
   if(!assetIds.has(item.crc)){
    if(assets.length>=10000)throw Error('Too many collision assets');
    const file=path.resolve(configDir,binding.collision),bytes=await plain(file,128*1024*1024);
    const id=assets.length+1;assetIds.set(item.crc,id);
    assets.push({crc:item.crc,basis:binding.basis,sourceHash:digest(bytes)});
    await fs.writeFile(path.join(stage,'asset-'+id+'.amphycol'),bytes,{flag:'wx'});
   }
   const assetId=assetIds.get(item.crc),sectors=s.width*s.height;
   placed.push([assetId,item.x,-item.y,item.z,...mapRotation(item.ypr),scale]);
   // Match the exact ID/cell assignment in native/MapCompile.cpp.
   const cell=Math.floor(Math.fround(-item.y)/SECTOR)*s.width+Math.floor(Math.fround(item.x)/SECTOR)+1;
   liveRows.push([sectors+placed.length,item.crc,sectors+assetId,cell,scale]);
  }
 }
 const plan=placementPlan(mapName,s,assets,placed);
 await fs.writeFile(path.join(stage,'plan.txt'),plan,{flag:'wx'});
 const raw=await fs.open(path.join(stage,'server-attrs.raw'),'wx');
 try{
  for(let ty=0;ty<s.height*4;ty++)for(let tx=0;tx<s.width*4;tx++){
   const a=attrs[Math.floor(ty/4)*s.width+Math.floor(tx/4)],values=treeValues(a,tx%4,ty%4,bindings.attributePolicy);
   const b=Buffer.alloc(values.length*4);
   for(let n=0;n<values.length;n++)b.writeUInt32LE(values[n],n*4);
   let pos=0;while(pos<b.length){const {bytesWritten}=await raw.write(b,pos,b.length-pos);if(!bytesWritten)throw Error('Short raw write');pos+=bytesWritten;}
  }
 }finally{await raw.close();}
 return {mapName,settings:s,assets,liveRows,objects:allObjects,scaledObjects,collisionMinor:placed.some(p=>p[8]!==1)?1:0,collisionInstances:placed.length,nonColliding:[...skips].map(([crc,count])=>({crc,count,reason:bindings.assets[String(crc)].reason}))};
}
async function main(){
 const args=process.argv.slice(2),scaleFlag=args.at(-1)==='--experimental-object-scale';
 if(scaleFlag)args.pop();
 const allowObjectScale=scaleFlag||process.env.AMPHY_EDITOR_OBJECT_SCALE==='1';
 if(args.length!==4)throw Error('Usage: node tools/compile-map.js native-exe saved-map-folder collision-bindings.json NEW-output-folder [--experimental-object-scale]');
 if(process.platform==='win32'&&path.extname(args[0]).toLowerCase()!=='.exe')throw Error('Expected native compiler exe');
 const exe=await fs.realpath(args[0]),source=await fs.realpath(args[1]),configFile=await fs.realpath(args[2]);
 const parent=await fs.realpath(path.dirname(path.resolve(args[3]))),out=path.join(parent,path.basename(path.resolve(args[3])));
 if(isInside(source,out)||isInside(out,source)||isInside(out,configFile)||isInside(out,exe))throw Error('Output must be separate from input');
 const cfg=validateBindings(JSON.parse((await plain(configFile,4*1024*1024)).toString('utf8')));
 // Reserve a new directory, never overwrite or merge with previous map exports.
 await fs.mkdir(out);
 let completed=false;
 try{
  const marker=path.join(out,'INCOMPLETE');await fs.writeFile(marker,'Build in progress; do not use.\n',{flag:'wx'});
  const mapName=path.basename(source),client=path.join(out,'client',mapName),server=path.join(out,'server',mapName),stage=path.join(out,'.stage'),native=path.join(stage,'native');
  await fs.mkdir(native,{recursive:true});await fs.mkdir(server,{recursive:true});
  const snapshot=await copySnapshot(source,client);
  const info=await prepare(client,cfg,path.dirname(configFile),stage,{allowObjectScale});
  const {stdout}=await run(exe,[stage,native],{shell:false,windowsHide:true,timeout:600000,maxBuffer:4*1024*1024});
  // Shared Jolt may print trace lines. Accept one JSON result at the end.
  const result=JSON.parse(stdout.trim().split(/\r?\n/).at(-1));
  if(!/^[a-f0-9]{64}$/.test(result.sceneHash)||result.joltActivation!=='pass'||result.attributeReadback!=='pass'||result.sectrees!==info.settings.width*info.settings.height*16)throw Error('Native verification failed');
  const collision=await plain(path.join(native,'map.amphycol'),512*1024*1024),attr=await plain(path.join(native,'server_attr'),128*1024*1024);
  if(collision.length<100||collision.subarray(0,8).toString('ascii')!=='AMPHYCOL'||collision.readUInt16LE(8)!==1||collision.readUInt16LE(10)!==info.collisionMinor)throw Error('Invalid collision file or unexpected scale version');
  const setting=await plain(path.join(client,'Setting.txt'),1024*1024);
  await fs.writeFile(path.join(server,'Setting.txt'),setting,{flag:'wx'});
  await fs.writeFile(path.join(server,'server_attr'),attr,{flag:'wx'});
  // Identical scene bytes for both sides. No automatic game-pack changes.
  await fs.writeFile(path.join(client,'map.amphycol'),collision,{flag:'wx'});
  await fs.writeFile(path.join(server,'map.amphycol'),collision,{flag:'wx'});
  await verifyMap(source,snapshot);
  const mapInputs=fingerprint(mapName,info.settings.width,info.settings.height,result.sceneHash,snapshot);
  await fs.writeFile(path.join(client,'map.inputs'),mapInputs,{flag:'wx'});
  const liveRows=info.liveRows;delete info.liveRows;
  if(result.instances!==info.settings.width*info.settings.height+liveRows.length)throw Error('Native instance count mismatch');
  // Editor-only optional index; no change to AMPHYCOL or server package.
  const version=info.scaledObjects?2:1;
  const instanceIndex=['AMPHYINSTANCES '+version+' '+result.sceneHash+' '+digest(mapInputs)+' '+info.settings.width+' '+info.settings.height+' '+liveRows.length,
    ...liveRows.map(row=>(version===2?[...row.slice(0,4),encodeScaleToken(row[4])]:row.slice(0,4)).join(' '))].join('\n')+'\n';
  await fs.writeFile(path.join(client,'map.instances'),instanceIndex,{flag:'wx'});
  const manifest={version:1,scope:'local-test-map-package',mapIndex:9001,...info,native:result,
   coordinateBasis:'map-local-cm-z-up',worldOrigin:[info.settings.baseX,info.settings.baseY,0],
   collisionSha256:digest(collision),serverAttrSha256:digest(attr),attributePolicy:cfg.attributePolicy,
   warnings:['No generated XY object blockers. Painted block bits retained. Existing server-only attributes are not imported.',
   'Client GR2/DDS/property resources remain external; no pack or spawn/index generation.',
   'All collision cells activated together; streaming and gameplay acceptance pending.',
   'Current client/server support only isolated map 9001; no production deployment.',
   ...(info.scaledObjects?['EXPERIMENTAL: scaled objects require matched visual and collision runtimes; scale-aware live index v2.']:[])]};
  await fs.rm(stage,{recursive:true,force:true});
  await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
  await fs.unlink(marker);completed=true;
  console.log(JSON.stringify({output:out,...manifest},null,2));
 }finally{
  if(!completed)console.error('Build incomplete; output is not usable. Inspect/remove the new build folder: '+out);
 }
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={validateBindings,prepare};
