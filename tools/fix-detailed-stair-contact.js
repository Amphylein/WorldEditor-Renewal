// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-detailed-stair-contact.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "      const auto ground=m_world.ShapeCastCapsule(start,m_profile.cylinderHalfHeightCm,\n          m_profile.radiusCm,{0,0,-distance},QueryMask::Ground,slopeCos,false,allowEdge);",
    "neu": "      // For edge support, cast the Minkowski-expanded capsule rather than\n      // adding skin / normal.z afterwards. The latter diverges at near-\n      // tangent contacts and can turn a valid downward step into an ascent.\n      const float castRadius=m_profile.radiusCm+(allowEdge?m_profile.skinWidthCm:0.0f);\n      const auto ground=m_world.ShapeCastCapsule(start,m_profile.cylinderHalfHeightCm,\n          castRadius,{0,0,-distance},QueryMask::Ground,slopeCos,false,allowEdge);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "      const float skin=m_profile.skinWidthCm/std::max(allowEdge?0.05f:slopeCos,ground.normal.z);",
    "neu": "      const float skin=allowEdge?0.0f:m_profile.skinWidthCm/std::max(slopeCos,ground.normal.z);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    Vec3 supportNormal{0,0,1};",
    "neu": "    // A ground-only sweep can ignore an intervening blocker. Verify every\n    // new edge landing along the original (non-expanded) capsule path.\n    auto edgePathClear=[&](const Vec3& start,const Vec3& end){\n      if(m_world.CapsuleOverlaps(end,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers))return false;\n      const auto delta=Subtract(end,start);\n      if(Length(delta)<=0.01f)return true;\n      const auto obstruction=m_world.ShapeCastCapsule(start,m_profile.cylinderHalfHeightCm,\n          m_profile.radiusCm,delta,blockers,-2.0f,true);\n      return !obstruction.hit||obstruction.fraction>=0.999f;\n    };\n    Vec3 supportNormal{0,0,1};"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "          if (support(across,m_profile.maxStepUpCm+m_profile.groundSnapCm,landing,supportNormal) &&\n              !m_world.CapsuleOverlaps(landing,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers)) {",
    "neu": "          const float reach=m_profile.maxStepUpCm+m_profile.groundSnapCm;\n          bool valid=support(across,reach,landing,supportNormal) &&\n              !m_world.CapsuleOverlaps(landing,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers);\n          // Keep the existing successful ascent path. When it cannot find\n          // support near the first tread, negotiate the rounded edge using\n          // the same requested XY displacement, never a forward teleport.\n          if(!valid&&m_profile.detailedStairDescent){\n            valid=support(across,reach,landing,supportNormal,true)&&\n                  landing.z>=before.z-0.01f&&landing.z<=raised.z+0.01f&&\n                  edgePathClear(across,landing);\n          }\n          if (valid) {"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    if(!supported && horizontal && m_profile.detailedStairDescent){",
    "neu": "    if(horizontal && m_profile.detailedStairDescent && !steppedThisSubstep &&\n       (!supported||landing.z>before.z+0.01f)){"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "        if(support(Add(candidate,{0,0,lift}),lift+probeDistance,edgeLanding,edgeNormal,true)&&\n           edgeLanding.z<=before.z+0.01f&&\n           !m_world.CapsuleOverlaps(edgeLanding,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers)){\n          // Check the downward path as well, including blocker-only faces.\n          const float dz=edgeLanding.z-candidate.z;\n          const auto obstruction=m_world.ShapeCastCapsule(candidate,m_profile.cylinderHalfHeightCm,\n              m_profile.radiusCm,{0,0,dz},blockers,-2.0f,true);\n          if(std::abs(dz)<=0.01f||!obstruction.hit||obstruction.fraction>=0.999f){\n            landing=edgeLanding;supportNormal=edgeNormal;supported=true;\n          }\n        }",
    "neu": "        const auto raisedCandidate=Add(candidate,{0,0,lift});\n        if(support(raisedCandidate,lift+probeDistance,edgeLanding,edgeNormal,true)&&\n           edgeLanding.z<=before.z+0.01f&&edgePathClear(raisedCandidate,edgeLanding)){\n          landing=edgeLanding;supportNormal=edgeNormal;supported=true;\n        }"
  }
];
const apply=function apply(s,e){
 const esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\r?\n/g,'\\r?\\n');
 const old=new RegExp(esc(e.old),'g'),done=new RegExp(esc(e.neu),'g');
 const a=[...s.matchAll(old)],b=[...s.matchAll(done)];
 if(b.length===1&&(a.length===0||(a.length===1&&a[0].index>=b[0].index&&a[0].index+a[0][0].length<=b[0].index+b[0][0].length)))return s;
 if(a.length!==1||b.length!==0)throw Error('Missing/ambiguous playtest anchor: '+e.p+' '+e.old.slice(0,90));
 const m=a[0];return s.slice(0,m.index)+e.neu.replace(/\n/g,s.includes('\r\n')?'\r\n':'\n')+s.slice(m.index+m[0].length);
};
const changes=new Map();
for(const e of edits){
 const p=path.join(root,e.p.startsWith('M2PhysicsLib/')?e.p:'metin2_client/Srcs/Client/'+e.p);
 if(!changes.has(p)){const original=fs.readFileSync(p);changes.set(p,{original,source:original.toString('latin1')});}
 const entry=changes.get(p);entry.source=apply(entry.source,e);
}
const modified=[...changes].filter(([p,e])=>!e.original.equals(Buffer.from(e.source,'latin1')));
if(!modified.length){console.log('[OK] Detailed stair contact fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-stair-contact-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Detailed stair contact fix installed; backup '+backup);
console.log('Rebuild the editor physics DLL and replay tests. No editor EXE change.');
