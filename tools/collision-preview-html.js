// GPL-3.0. Offline wireframe display. No physics or server connection.
'use strict';
function viewer(){
 const data=JSON.parse(document.getElementById('data').textContent);
 const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
 const center=data.bounds.min.map((v,k)=>(v+data.bounds.max[k])/2);
 const radius=Math.max(1,Math.hypot(...data.bounds.max.map((v,k)=>v-data.bounds.min[k]))/2);
 let yaw=.65,pitch=.55,zoom=1,drag=null,pan=[0,0];
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
  ctx.fillStyle='#18202a';ctx.fillRect(0,0,w,h);
  const factor=Math.min(w,h)*.43/radius*zoom;
  const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const project=(x,y,z)=>{
   x-=center[0];y-=center[1];z-=center[2];
   return [w/2+pan[0]+factor*(co*x-si*y),h/2+pan[1]-factor*(sp*(si*x+co*y)+cp*z)];
  };
  for(const [role,color] of [['ground','#60b6ff'],['blocker','#ffac64'],['both','#61d8a1']]){
   if(!document.getElementById(role).checked)continue;
   const v=data.layers[role];ctx.strokeStyle=color;ctx.beginPath();
   for(let i=0;i<v.length;i+=6){const a=project(v[i],v[i+1],v[i+2]),b=project(v[i+3],v[i+4],v[i+5]);ctx.moveTo(...a);ctx.lineTo(...b);}
   ctx.stroke();
  }
 }
 canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,pan:e.shiftKey};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;const x=e.clientX-drag.x,y=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;if(drag.pan){pan[0]+=x;pan[1]+=y;}else{yaw+=x*.008;pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,pitch+y*.008));}draw();});
 for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,()=>drag=null);
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.02,Math.min(100,zoom*Math.exp(-e.deltaY*.001)));draw();},{passive:false});
 for(const id of ['ground','blocker','both'])document.getElementById(id).onchange=draw;
 document.getElementById('reset').onclick=()=>{yaw=.65;pitch=.55;zoom=1;pan=[0,0];draw();};
 document.getElementById('top').onclick=()=>{pitch=Math.PI/2;draw();};
 document.getElementById('stats').textContent=data.counts.instances+' instances | '+data.counts.shapes+' shapes | '+data.counts.lines+' lines | cm / Z-up';
 window.addEventListener('resize',draw);draw();
}
function html(data){
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Amphy collision wireframe</title><style>body{margin:0;background:#18202a;color:#eee;font:14px system-ui;height:100vh;display:flex;flex-direction:column}header,footer{padding:12px}header{display:flex;gap:14px;flex-wrap:wrap}canvas{flex:1;min-height:0;width:100%;touch-action:none}label{white-space:nowrap}</style><header><b>Amphy collision wireframe</b><label style="color:#60b6ff"><input type="checkbox" id="ground" checked>Ground</label><label style="color:#ffac64"><input type="checkbox" id="blocker" checked>Blocker</label><label style="color:#61d8a1"><input type="checkbox" id="both" checked>Both</label><button id="reset">Reset</button><button id="top">Top</button></header><canvas></canvas><footer><div id="stats"></div>Orbit: drag | Pan: Shift-drag | Zoom: wheel. Collision-only, all edges visible; primitives approximated. No walkability or render-model comparison.</footer><script type="application/json" id="data">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script><script>('+viewer.toString()+')()</script></html>';
}
module.exports={html};
