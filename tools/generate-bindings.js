#!/usr/bin/env node
// GPL-3.0. Generate a reviewable collision binding catalogue, never change properties.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {property,modelRelative}=require('./property-bindings-core');
const {settings,sectorName,objects}=require('./map-compile-core');
const {validateBindings}=require('./compile-map');
async function walk(dir,output){
 for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const p=path.join(dir,e.name);
  if(e.isSymbolicLink())throw Error('Property symlink: '+p);
  if(e.isDirectory())await walk(p,output);
  else if(e.isFile()&&/\.(prb|prt|pre|prd|pra)$/i.test(e.name)){
   if(output.length>=100000)throw Error('Property count limit');
   output.push(p);
  }
 }
}
async function exists(file){
 try{const s=await fs.lstat(file);return s.isFile()&&!s.isSymbolicLink();}
 catch(e){if(e.code==='ENOENT')return false;throw e;}
}
async function main(){
 const args=process.argv.slice(2),allowObjectScale=args.at(-1)==='--experimental-object-scale';
 if(allowObjectScale)args.pop();
 if(args.length!==4&&args.length!==5)throw Error('Usage: node tools/generate-bindings.js saved-map-folder property-folder "Ymir Work folder" NEW-bindings.json [explicit-bindings.json]');
 const [map,properties,ymir,out,explicit]=args.map(p=>path.resolve(p));
 const s=settings(await fs.readFile(path.join(map,'Setting.txt'),'utf8'));
 const required=new Set(),scaled=new Set();
 for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++)
  for(const item of objects(await fs.readFile(path.join(map,sectorName(x,y),'AreaData.txt'),'utf8'),{allowObjectScale})){
   required.add(String(item.crc));if((item.scale??1)!==1)scaled.add(String(item.crc));
  }
 const found=new Map(),unresolved=[],assets={};
 if(explicit){
  const cfg=validateBindings(JSON.parse((await fs.readFile(explicit,'utf8')).replace(/^\uFEFF/,'')));
  for(const crc of required){const v=cfg.assets[crc];if(!v)continue;
   assets[crc]=v.nonColliding?{...v}:{...v,collision:path.resolve(path.dirname(explicit),v.collision)};
  }
 }
 const missing=new Set([...required].filter(crc=>!Object.hasOwn(assets,crc)));
 const verify=new Set([...missing,...scaled]);
 const files=[];if(verify.size)await walk(properties,files);
 for(const file of files){
  const st=await fs.stat(file);if(st.size>1024*1024)throw Error('Oversized property: '+file);
  const bytes=await fs.readFile(file);
  // The CRC header is ASCII even if the remaining fields use a legacy codepage.
  // Ignore unused properties before attempting strict UTF-8 decoding.
  const crc=bytes.toString('latin1').split(/\r?\n/,2)[1]?.trim();
  if(!verify.has(crc))continue;
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const p=property(text);
  if(found.has(p.crc))throw Error('Duplicate used property CRC '+p.crc);
  found.set(p.crc,p);
 }
 for(const crc of [...missing].sort((a,b)=>Number(a)-Number(b))){
  const p=found.get(crc);
  if(!p){unresolved.push({crc,reason:'Property not found'});continue;}
  if(p.type==='effect'){assets[crc]={nonColliding:true,reason:'Effect property (visual only)'};continue;}
  if(p.type!=='building'){unresolved.push({crc,type:p.type,name:p.name,reason:'Explicit collision decision required'});continue;}
  try{
   const rel=modelRelative(p.model),model=path.join(ymir,...rel.split('/')),collision=model.replace(/\.gr2$/i,'.amphycol');
   if(!await exists(model))throw Error('GR2 missing');
   if(!await exists(collision)){
    const old=model.replace(/\.gr2$/i,'.mdatr');
    throw Error(await exists(old)?'MDATR only; convert with shared converter, then review basis':'No collision sidecar');
   }
   assets[crc]={collision:path.relative(path.dirname(out),collision),basis:'render'};
  }catch(e){unresolved.push({crc,type:p.type,name:p.name,model:p.model,reason:e.message});}
 }
 for(const crc of scaled){
  const p=found.get(crc);
  if(!p||p.type!=='building'||!assets[crc])throw Error('Scaled CRC must resolve to a building property: '+crc);
  const model=path.join(ymir,...modelRelative(p.model).split('/'));
  if(!await exists(model))throw Error('Scaled building GR2 missing: '+crc);
  assets[crc].allowUniformScale=true;
 }
 const result={version:1,attributePolicy:'3d-painted',assets};
 // Partial catalogues are explicitly labelled, never treated as complete.
 if(unresolved.length)result.unresolved=unresolved;
 await fs.writeFile(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({output:out,required:required.size,resolved:Object.keys(assets).length,unresolved},null,2));
 if(unresolved.length)process.exitCode=2;
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
