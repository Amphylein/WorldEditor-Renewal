#!/usr/bin/env node
'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {buildLines}=require('./collision-geometry'),{html}=require('./collision-preview-html');
const {linesText}=require('./collision-overlay-format');
async function main(){
 const args=process.argv.slice(2);
 if(args.length!==3&&args.length!==5)throw Error('Usage: node tools/collision-preview.js dump-executable input.amphycol output.html OR output.aclines map_name same|flip');
 const [exe,input,output]=args.map(p=>path.resolve(p));
 if(process.platform==='win32'&&path.extname(exe).toLowerCase()!=='.exe')throw Error('Expected native executable');
 const overlay=args.length===5;
 if(path.extname(input).toLowerCase()!=='.amphycol'||path.extname(output).toLowerCase()!==(overlay?'.aclines':'.html'))throw Error('Unexpected input/output extension');
 const {stdout}=await promisify(execFile)(exe,[input],{shell:false,windowsHide:true,maxBuffer:160*1024*1024,timeout:120000});
 const scene=JSON.parse(stdout),data=buildLines(scene,overlay?10000:250000);
 // Exclusive creation. The native source file is never modified.
 await fs.writeFile(output,overlay?linesText(data,args[3],scene.hash,args[4]):html(data),{flag:'wx',encoding:'utf8'});
 console.log(JSON.stringify({output,sceneHash:scene.hash,...data.counts,bounds:data.bounds},null,2));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
