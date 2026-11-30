// GPL-3.0. Explicit renderer-basis conversion for debug-only interchange.
'use strict';
function linesText(data,map,hash,renderY){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(map)||! /^[0-9a-f]{64}$/.test(hash)||!['same','flip'].includes(renderY))
  throw Error('Invalid map, scene hash or render Y convention');
 const rows=[];
 for(const [role,id] of [['ground',1],['blocker',2],['both',3]]){
  const coords=data.layers[role];
  if(!Array.isArray(coords)||coords.length%6)throw Error('Malformed lines');
  for(let n=0;n<coords.length;n+=6){
   if(rows.length>=10000)throw Error('Editor overlay exceeds 10000 lines; use HTML for larger scenes');
   const row=coords.slice(n,n+6);
   if(row.some(x=>!Number.isFinite(x)||Math.abs(x)>100000000))throw Error('Coordinate outside overlay range');
   if(renderY==='flip'){row[1]=-row[1];row[4]=-row[4];}
   rows.push(id+' '+row.map(x=>Math.fround(x).toString()).join(' '));
  }
 }
 if(!rows.length)throw Error('Empty overlay');
 return ['AMPHYLINES 1 '+map+' '+hash+' '+renderY+' '+rows.length,...rows].join('\n')+'\n';
}
module.exports={linesText};
