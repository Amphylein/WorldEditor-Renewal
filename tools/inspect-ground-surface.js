// GPL-3.0. Read-only geometric investigation of an existing compiled map.
// Not a Jolt raycast: reports candidate mesh/box faces, including backfaces.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {transform}=require('./collision-geometry');
function collect(scene,x,y,z,transform){
 const assets=new Map(scene.assets.map(a=>[a.id,a])),hits=[],unresolved=[];
 let count=0;
 for(const i of scene.instances){
  const asset=assets.get(i.asset);if(!asset)throw Error("Unknown asset "+i.asset);
  for(const s of asset.shapes){
   if(!(s.flags&1))continue;
   const world=p=>transform(i.transform,transform(s.transform,p));
   const identity={instance:i.id,asset:i.asset,cell:i.cell,shape:s.id,kind:s.kind,flags:s.flags,instancePosition:i.transform.p,shapePosition:s.transform.p};
   function triangle(a,b,c,index,local){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    if(Math.abs(nz)<1e-8)return;
    const dx=x-a[0],dy=y-a[1],u=(dx*vy-dy*vx)/nz,v=(ux*dy-uy*dx)/nz;
    if(u< -1e-6||v< -1e-6||u+v>1+1e-6)return;
    const h=a[2]+u*uz+v*vz;
    if(Math.abs(z-h)>1000)return;
    count++;hits.push({...identity,triangle:index,z:h,feetMinusSurface:z-h,normalZ:nz/Math.hypot(nx,ny,nz),worldTriangle:[a,b,c],localTriangle:local});
   }
   if(s.kind===1){
    for(let n=0;n<s.indices.length;n+=3){
     const local=[s.vertices[s.indices[n]],s.vertices[s.indices[n+1]],s.vertices[s.indices[n+2]]];
     triangle(...local.map(world),n/3,local);
    }
   }else if(s.kind===2||s.kind===5){
    const [a,b,c]=s.dimensions.map((v,k)=>k===2?Math.max(.2,v)/2:v/2);
    const local=Array.from({length:8},(_,n)=>[(n&1)?a:-a,(n&2)?b:-b,(n&4)?c:-c]);
    const v=local.map(world),faces=[[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]];
    for(let j=0;j<faces.length;j++){
     const [a,b,c,d]=faces[j];triangle(v[a],v[b],v[c],j*2,[local[a],local[b],local[c]]);triangle(v[a],v[c],v[d],j*2+1,[local[a],local[c],local[d]]);
    }
   }else unresolved.push(identity);
  }
 }
 hits.sort((a,b)=>Math.abs(a.feetMinusSurface)-Math.abs(b.feetMinusSurface));
 return {matchingTriangles:count,hits:hits.slice(0,40),unresolvedGroundPrimitives:unresolved.slice(0,40),unresolvedCount:unresolved.length};
}
async function main(){
 const [dumpArg,mapArg,xArg,yArg,zArg,...extra]=process.argv.slice(2);
 if(extra.length||[dumpArg,mapArg,xArg,yArg,zArg].some(v=>v===undefined))throw Error('Usage: node tools/inspect-ground-surface.js collision-dump.exe compiled-map.amphycol X Y feetZ');
 const [x,y,z]=[xArg,yArg,zArg].map(Number);
 if(![x,y,z].every(Number.isFinite))throw Error('Expected finite map coordinates in cm');
 const dump=path.resolve(dumpArg),map=path.resolve(mapArg);
 if(path.basename(map).toLowerCase()!=='map.amphycol')throw Error('Use the compiled map.amphycol');
 const packageDir=path.dirname(path.dirname(path.dirname(map)));
 const manifest=JSON.parse(await fs.readFile(path.join(packageDir,'manifest.json'),'utf8'));
 if(manifest.version!==1||!Array.isArray(manifest.assets)||!manifest.settings)throw Error('Unsupported map manifest');
 const {stdout}=await promisify(execFile)(dump,[map],{shell:false,windowsHide:true,maxBuffer:160*1024*1024,timeout:120000});
 const scene=JSON.parse(stdout);
 if(scene.version!==1||scene.hash!==manifest.native?.sceneHash)throw Error('Dump does not match package manifest');
 const bindingPath=path.join(path.dirname(packageDir),'resolved-bindings.json');
 let bindings=null;try{bindings=JSON.parse(await fs.readFile(bindingPath,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const sectors=manifest.settings.width*manifest.settings.height;
 if(!Number.isSafeInteger(sectors)||sectors<1)throw Error('Invalid map dimensions');
 const report=collect(scene,x,y,z,transform);
 for(const h of [...report.hits,...report.unresolvedGroundPrimitives]){
  if(h.asset<=sectors){h.sourceType='terrain';continue;}
  const entry=manifest.assets[h.asset-sectors-1];h.sourceType='object';
  if(entry){h.crc=entry.crc;h.sourceHash=entry.sourceHash;h.basis=entry.basis;
   const b=bindings?.assets?.[String(entry.crc)];
   if(b?.collision)h.sourceFile=path.resolve(path.dirname(bindingPath),b.collision);
  }
 }
 console.log(JSON.stringify({map,sceneHash:scene.hash,query:{x,y,feetZ:z},note:'Geometric candidates within 1000 cm; not runtime body IDs. Negative normalZ indicates a downward face. Curved ground primitives are not solved. Source files are not modified.',...report},null,2));
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={collect};
