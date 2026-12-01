// GPL-3.0. Explicit per-asset render-pose translation for legacy MDATR.
// The native converter/validator remain authoritative. Never overwrite an asset.
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto'),{execFile}=require('node:child_process'),{promisify}=require('node:util');
const exec=promisify(execFile),assert=require('node:assert/strict');
const hash=b=>createHash('sha256').update(b).digest();
function translate(input,delta){
 if(delta.length!==3||!delta.every(v=>Number.isFinite(v)&&Math.abs(v)<=100000))throw Error('Invalid render-basis translation (cm)');
 const b=Buffer.from(input),H=100;
 if(b.length<H||b.toString('ascii',0,8)!=='AMPHYCOL'||b.readUInt16LE(8)!==1||b.readUInt16LE(10)!==0||b.readUInt32LE(12)!==0x01020304||b.readUInt32LE(16)!==H||b.readBigUInt64LE(20)!==BigInt(b.length)||!hash(b.subarray(H)).equals(b.subarray(28,60)))throw Error('Invalid AMPHYCOL v1.0 header/hash');
 const [assets,instances,cells,shapes,vertices,indices]=Array.from({length:6},(_,i)=>b.readUInt32LE(60+i*4));
 if(assets!==1||instances!==1||cells!==1||!shapes||shapes>100000||vertices>16000000||indices>48000000||b.subarray(84,100).some(Boolean))throw Error('Expected single reusable asset');
 let p=H;
 function skip(n){if(!Number.isSafeInteger(n)||n<0||p+n>b.length)throw Error('Truncated AMPHYCOL');const o=p;p+=n;return o;}
 function u32(){return b.readUInt32LE(skip(4));}
 function string(){const n=u32();if(n>4096)throw Error('Invalid string');skip(n);}
 string();const cell=u32();string();const asset=u32();string();
 if(u32()!==shapes)throw Error('Shape count mismatch');
 let nv=0,ni=0;
 for(let i=0;i<shapes;i++){
  const o=skip(64),kind=b.readUInt32LE(o+4),flags=b.readUInt32LE(o+8);
  if(kind<1||kind>5||flags<1||flags>3)throw Error('Unsupported shape');
  for(let k=0;k<3;k++){
   const at=o+16+k*4,original=b.readFloatLE(at),corrected=original+delta[k];
   if(!Number.isFinite(original)||!Number.isFinite(Math.fround(corrected)))throw Error('Non-finite translation');
   b.writeFloatLE(corrected,at);
  }
  const v=b.readUInt32LE(o+56),n=b.readUInt32LE(o+60);nv+=v;ni+=n;
  if(nv>vertices||ni>indices)throw Error('Geometry count mismatch');
  skip(v*12+n*4);
 }
 const o=skip(44);
 if(b.readUInt32LE(o+4)!==asset||b.readUInt32LE(o+8)!==cell||b.readUInt32LE(o+12)!==0||
    [16,20,24,28,32,36].some(k=>b.readFloatLE(o+k)!==0)||Math.abs(b.readFloatLE(o+40))!==1||p!==b.length||nv!==vertices||ni!==indices)throw Error('Expected identity asset instance and exact geometry counts');
 hash(b.subarray(H)).copy(b,28);
 return {bytes:b,shapes,vertices,indices};
}
function selfTest(){
 const num=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
 const str=s=>Buffer.concat([num(s.length),Buffer.from(s)]);
 const shape=(kind,flags,v,n)=>{const b=Buffer.alloc(64+v*12+n*4);b.writeUInt32LE(kind,4);b.writeUInt32LE(flags,8);b.writeFloatLE(1,40);b.writeUInt32LE(v,56);b.writeUInt32LE(n,60);return b;};
 const mesh=shape(1,1,3,3),box=shape(2,2,0,0);box.writeFloatLE(10,16);
 const instance=Buffer.alloc(44);instance.writeFloatLE(1,40);
 const prefix=Buffer.concat([str('test'),num(0),str('cell'),num(0),str('asset'),num(2)]);
 const payload=Buffer.concat([prefix,mesh,box,instance]),h=Buffer.alloc(100);
 h.write('AMPHYCOL');h.writeUInt16LE(1,8);h.writeUInt32LE(0x01020304,12);h.writeUInt32LE(100,16);h.writeBigUInt64LE(BigInt(100+payload.length),20);hash(payload).copy(h,28);
 [1,1,1,2,3,3].forEach((v,i)=>h.writeUInt32LE(v,60+i*4));
 const original=Buffer.concat([h,payload]),o=100+prefix.length,delta=[2.77972,-0.61657,-28.53649];
 const t=translate(original,delta).bytes;
 assert.equal(t.readFloatLE(o+24),Math.fround(delta[2]));assert.equal(t.readFloatLE(o+mesh.length+16),Math.fround(10+delta[0]));
 assert.ok(t.subarray(o+64,o+mesh.length).equals(original.subarray(o+64,o+mesh.length)));
 const normalized=Buffer.from(t);original.copy(normalized,28,28,60);for(const q of [o,o+mesh.length])original.copy(normalized,q+16,q+16,q+28);
 assert.ok(normalized.equals(original));assert.ok(hash(t.subarray(100)).equals(t.subarray(28,60)));
 const corrupt=Buffer.from(original);corrupt[corrupt.length-1]^=1;assert.throws(()=>translate(corrupt,delta),/hash/);assert.throws(()=>translate(original,[0,0,Infinity]));
 console.log('Translation self-test passed (mesh, blocker, unchanged payload, hash, corrupt input)');
}
async function run(exe,args){
 const r=await exec(exe,args,{shell:false,windowsHide:true,timeout:120000,maxBuffer:4*1024*1024});if(r.stdout)process.stdout.write(r.stdout);if(r.stderr)process.stderr.write(r.stderr);
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length===1&&args[0]==='--self-test'){selfTest();return;}
 if(args.length!==6)throw Error('Usage: node tools/align-mdatr-render-pose.js converter.exe input.mdatr new-output.amphycol dx dy dz');
 const [converterArg,inputArg,outputArg,...d]=args,delta=d.map(Number);
 if(d.some(v=>!v.trim())||!delta.every(v=>Number.isFinite(v)&&Math.abs(v)<=100000))throw Error('Invalid translation');
 const converter=path.resolve(converterArg),input=path.resolve(inputArg),output=path.resolve(outputArg);
 if(path.extname(input).toLowerCase()!=='.mdatr'||path.extname(output).toLowerCase()!=='.amphycol')throw Error('Expected original MDATR and new AMPHYCOL output');
 for(const f of [converter,input])if(!(await fs.stat(f)).isFile())throw Error('Not a file: '+f);
 try{await fs.lstat(output);throw Error('Refusing to overwrite '+output);}catch(e){if(e.code!=='ENOENT')throw e;}
 const dir=await fs.mkdtemp(path.join(path.dirname(output),'.amphy-pose-'));
 try{
  const fresh=path.join(dir,'fresh.amphycol'),corrected=path.join(dir,'corrected.amphycol');
  await run(converter,['convert',input,fresh]);
  await run(converter,['validate',fresh]);
  const st=await fs.stat(fresh);if(st.size>128*1024*1024)throw Error('Asset exceeds diagnostic size budget');
  const result=translate(await fs.readFile(fresh),delta);
  await fs.writeFile(corrected,result.bytes,{flag:'wx'});
  await run(converter,['validate',corrected]);
  await fs.link(corrected,output);
  console.log('[OK] Render translation '+delta.join(', ')+' cm applied to '+result.shapes+' shapes; '+result.vertices+' vertices and '+result.indices+' indices unchanged. '+output);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={translate,selfTest};
