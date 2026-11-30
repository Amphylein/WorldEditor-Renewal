// GPL-3.0. Saved-map compiler input contracts, independent of MFC.
'use strict';
const CELL=200, SECTOR=25600, ATTR_SIDE=256, TREE_SIDE=128;
function integer(text,label,min,max){
 if(!/^-?\d+$/.test(String(text)))throw Error('Invalid '+label);
 const v=Number(text);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error('Out of range '+label);return v;
}
function number(text,label){
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(String(text)))throw Error('Invalid '+label);
 const v=Number(text);if(!Number.isFinite(v)||Math.abs(v)>1e8)throw Error('Out of range '+label);return v;
}
function settings(text){
 const fields=new Map();
 for(const row of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const [key,...v]=row.trim().split(/\s+/);
  const k=key.toLowerCase();if(!['mapsize','baseposition','cellscale','heightscale'].includes(k))continue;
  if(fields.has(k))throw Error('Duplicate '+key);fields.set(k,v);
 }
 function get(k,n){const v=fields.get(k);if(v?.length!==n)throw Error('Missing/invalid '+k);return v;}
 const [width,height]=get('mapsize',2).map(x=>integer(x,'MapSize',1,64));
 if(width*height>64)throw Error('Experimental compiler supports at most 64 terrain sectors');
 const [baseX,baseY]=get('baseposition',2).map(x=>integer(x,'BasePosition',0,419424000));
 if(baseX%6400||baseY%6400||baseX+width*SECTOR>419430400||baseY+height*SECTOR>419430400)throw Error('BasePosition must be sectree aligned and in range');
 if(integer(get('cellscale',1)[0],'CellScale',1,1000)!==CELL)throw Error('Only CellScale 200 supported');
 const heightScale=number(get('heightscale',1)[0],'HeightScale');
 if(heightScale<=0||heightScale>100)throw Error('Invalid HeightScale');
 return {width,height,baseX,baseY,heightScale};
}
function sectorName(x,y){return String(x*1000+y).padStart(6,'0');}
function objects(text){
 const rows=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(rows.shift()!=='AreaDataFile')throw Error('Expected AreaDataFile');
 const out=[];
 while(rows.length){
  const line=rows.shift();
  const end=line.match(/^ObjectCount\s+(\d+)$/i);
  if(end){
   if(rows.length||integer(end[1],'ObjectCount',0,1000000)!==out.length)throw Error('ObjectCount mismatch');
   return out;
  }
  if(line.toLowerCase()!=='start object'+String(out.length).padStart(3,'0'))throw Error('Unexpected object record: '+line);
  const values=[];
  while(rows.length&&rows[0].toLowerCase()!=='end object')values.push(...rows.shift().split(/\s+/));
  if(!rows.length||values.length<6)throw Error('Incomplete object record');
  rows.shift();
  const [x,y,z]=values.slice(0,3).map(v=>number(v,'position'));
  const crc=integer(values[3],'CRC',0,4294967295);
  const rotation=values[4].split('#');
  if(rotation.length!==1&&rotation.length!==3)throw Error('Invalid rotation');
  const angles=rotation.map(v=>number(v,'rotation'));
  // Current game Area.cpp uses atoi and drops last char of yaw token.
  // Reject fractional or incompatible tokens instead of silently diverging.
  if(angles.some(v=>!Number.isInteger(v)))throw Error('Fractional rotation needs matching client loader correction');
  if(rotation.length===3&&Number.parseInt(rotation[0].slice(0,-1),10)!==angles[0])throw Error('Yaw token incompatible with current client parser; resave in editor');
  const ypr=angles.length===1?[0,0,angles[0]]:angles;
  const bias=number(values[5],'height bias');
  for(const token of values.slice(6))integer(token,'portal',1,255);
  out.push({x,y,z:z+bias,crc,ypr});
 }
 throw Error('Missing ObjectCount');
}
function attrValue(byte,mode){
 if(!Number.isInteger(byte)||byte<0||byte>255)throw Error('Invalid attr byte');
 if(!['legacy-painted','3d-painted'].includes(mode))throw Error('Explicit attribute policy required');
 // WE uses low nibble checkboxes, high nibble event number.
 // Server GetEventAttribute shifts by 8. Unknown bit 3 fails closed.
 if(byte&8)throw Error('Unknown painted attribute bit 3; resolve explicitly before export');
 return (byte&7)|((byte>>4)<<8);
}
function decodeAttr(bytes){
 if(bytes.length!==6+ATTR_SIDE*ATTR_SIDE||bytes[0]!==0x4a||bytes[1]!==0x0a||bytes[2]!==0||bytes[3]!==1||bytes[4]!==0||bytes[5]!==1)
  throw Error('Invalid attr.atr header/length');
 return bytes.subarray(6);
}
function treeValues(attr,treeX,treeY,mode){
 if(attr.length!==ATTR_SIDE*ATTR_SIDE||!Number.isInteger(treeX)||!Number.isInteger(treeY)||treeX<0||treeX>3||treeY<0||treeY>3)throw Error('Invalid sectree coordinates');
 const out=new Uint32Array(TREE_SIDE*TREE_SIDE);
 for(let y=0;y<TREE_SIDE;y++)for(let x=0;x<TREE_SIDE;x++)
  out[y*TREE_SIDE+x]=attrValue(attr[(treeY*64+(y>>1))*ATTR_SIDE+treeX*64+(x>>1)],mode);
 return out;
}
function heights(bytes,scale){
 if(bytes.length!==131*131*2)throw Error('Expected 131x131 uint16 height.raw');
 const out=new Float32Array(129*129);
 for(let y=0;y<129;y++)for(let x=0;x<129;x++){
  const i=((y+1)*131+x+1)*2;
  out[y*129+x]=Math.fround((bytes[i]|bytes[i+1]<<8)*Math.fround(scale));
 }
 return out;
}
function seam(left,right,axis){
 for(let i=0;i<129;i++){
  const a=axis==='x'?left[i*129+128]:left[128*129+i];
  const b=axis==='x'?right[i*129]:right[i];
  if(a!==b)throw Error('Terrain seam mismatch '+axis+' sample '+i);
 }
}
function mul(a,b){
 const [x,y,z,w]=a,[X,Y,Z,W]=b;return [w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z];
}
function mapRotation(ypr){
 // D3DX yaw(Y) pitch(X) roll(Z), applied roll then pitch then yaw.
 // F=diag(1,-1,1) converts renderer coordinates to map coordinates.
 const [y,p,r]=ypr.map(v=>v*Math.PI/360);
 const q=mul(mul([0,Math.sin(y),0,Math.cos(y)],[Math.sin(p),0,0,Math.cos(p)]),[0,0,Math.sin(r),Math.cos(r)]);
 return [-q[0],q[1],-q[2],q[3]];
}
module.exports={settings,sectorName,objects,attrValue,decodeAttr,treeValues,heights,seam,mapRotation,SECTOR,TREE_SIDE};
