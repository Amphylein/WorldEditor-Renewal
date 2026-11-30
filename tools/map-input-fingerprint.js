// GPL-3.0. Map input fingerprint; detects stale saved-map geometry, not a signature.
'use strict';
const {sectorName}=require('./map-compile-core');
function inputNames(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>64)throw Error('Invalid map dimensions');
 const names=['Setting.txt','amphy-editor-mode.txt'];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)
  for(const name of ['height.raw','attr.atr','AreaData.txt'])names.push(sectorName(x,y)+'/'+name);
 return names;
}
function fingerprint(map,width,height,sceneHash,snapshot){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(map)||!/^[a-f0-9]{64}$/.test(sceneHash))throw Error('Invalid fingerprint header');
 const normalized=new Map();
 for(const [name,hash] of snapshot){
  const key=name.replace(/\\/g,'/');
  if(normalized.has(key))throw Error('Ambiguous snapshot path');
  normalized.set(key,hash);
 }
 return ['AMPHYINPUTS 1 '+map+' '+width+' '+height+' '+sceneHash,
  ...inputNames(width,height).map(name=>{
   const hash=normalized.get(name);
   if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Missing input fingerprint: '+name);
   return hash+' '+name;
  })].join('\n')+'\n';
}
module.exports={inputNames,fingerprint};
