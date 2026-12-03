// GPL-3.0. Geometry-only display adapter; no collision solver or binary decoder.
'use strict';
const LIMIT=1500000;
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(x=>typeof x==='number'&&Number.isFinite(x));
function transform(t,p){
 if(!finite3(t?.p)||!finite3(p)||!Array.isArray(t.q)||t.q.length!==4||!t.q.every(Number.isFinite))throw Error('Invalid transform');
 const [x,y,z,w]=t.q;
 if(Math.abs(x*x+y*y+z*z+w*w-1)>0.002)throw Error('Invalid quaternion');
 // q*p*q conjugate, matching the runtime even for near-unit quaternions.
 const [a,b,c]=p, dot=x*a+y*b+z*c, k=w*w-x*x-y*y-z*z;
 const result=[k*a+2*x*dot+2*w*(y*c-z*b)+t.p[0],
 k*b+2*y*dot+2*w*(z*a-x*c)+t.p[1],k*c+2*z*dot+2*w*(x*b-y*a)+t.p[2]];
 if(!finite3(result))throw Error('Nonfinite transformed point');
 return result;
}
function buildLines(scene,maxLines=LIMIT){
 if(!Number.isSafeInteger(maxLines)||maxLines<1||maxLines>LIMIT)throw Error('Invalid line budget');
 if(scene?.version!==1||!Array.isArray(scene.assets)||!Array.isArray(scene.instances))throw Error('Unsupported scene dump');
 const assets=new Map();
 for(const a of scene.assets){
  if(!Number.isSafeInteger(a.id)||assets.has(a.id)||!Array.isArray(a.shapes))throw Error('Invalid asset');
  assets.set(a.id,a);
 }
 const layers={ground:[],blocker:[],both:[]}, counts={instances:0,shapes:0,lines:0};
 const ids=new Set();
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 for(const i of scene.instances){
  if(!Number.isSafeInteger(i.id)||ids.has(i.id)||!assets.has(i.asset))throw Error('Invalid instance');
  const scale=i.scale??1;
  if(!Number.isFinite(scale)||scale<Math.fround(.01)||scale>100)throw Error('Invalid instance scale');
  ids.add(i.id);counts.instances++;
  for(const s of assets.get(i.asset).shapes){
   const role=({1:'ground',2:'blocker',3:'both'})[s.flags];
   if(!role)throw Error('Unsupported static collision role: '+s.flags);
   counts.shapes++;
   const world=p=>transform(i.transform,transform(s.transform,p).map(v=>v*scale));
   function edge(a,b){
    if(++counts.lines>maxLines)throw Error('Preview line budget exceeded; choose a smaller scene');
    const points=[world(a),world(b)];
    for(const v of points)for(let k=0;k<3;k++){
     bounds.min[k]=Math.min(bounds.min[k],v[k]);bounds.max[k]=Math.max(bounds.max[k],v[k]);
    }
    layers[role].push(...points[0],...points[1]);
   }
   if(s.kind===1){
    if(!Array.isArray(s.vertices)||!Array.isArray(s.indices)||s.indices.length%3)throw Error('Malformed triangle mesh');
    for(let n=0;n<s.indices.length;n+=3){
     const idx=s.indices.slice(n,n+3);
     if(idx.some(k=>!Number.isSafeInteger(k)||k<0||k>=s.vertices.length))throw Error('Invalid triangle index');
     const [a,b,c]=idx.map(k=>s.vertices[k]);
     edge(a,b);edge(b,c);edge(c,a);
    }
    continue;
   }
   if(!finite3(s.dimensions)||s.dimensions.some(x=>x<=0))throw Error('Invalid primitive dimensions');
   const [x,y,z]=s.dimensions.map(v=>v/2);
   if(s.kind===2||s.kind===5){
    const h=Math.max(z,0.1); // shared facade clamps box and bounded-plane thickness
    const points=Array.from({length:8},(_,n)=>[(n&1)?x:-x,(n&2)?y:-y,(n&4)?h:-h]);
    for(let n=0;n<8;n++)for(const bit of [1,2,4])if(!(n&bit))edge(points[n],points[n|bit]);
   }else if(s.kind===3||s.kind===4){
    const count=32;
    const ring=(point)=>{
     for(let j=0;j<count;j++)edge(point(j*2*Math.PI/count),point((j+1)*2*Math.PI/count));
    };
    if(s.kind===3){
     ring(a=>[x*Math.cos(a),x*Math.sin(a),0]);
     ring(a=>[x*Math.cos(a),0,x*Math.sin(a)]);
     ring(a=>[0,x*Math.cos(a),x*Math.sin(a)]);
    }else{
     ring(a=>[x*Math.cos(a),x*Math.sin(a),-z]);
     ring(a=>[x*Math.cos(a),x*Math.sin(a),z]);
     for(let j=0;j<8;j++){
      const a=j*Math.PI/4;edge([x*Math.cos(a),x*Math.sin(a),-z],[x*Math.cos(a),x*Math.sin(a),z]);
     }
    }
   }else throw Error('Unsupported shape kind: '+s.kind);
  }
 }
 if(!counts.lines)throw Error('No collision geometry');
 return {layers,counts,bounds};
}
module.exports={transform,buildLines};
