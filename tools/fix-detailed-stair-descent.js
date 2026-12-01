// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/fix-detailed-stair-descent.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "M2PhysicsLib/include/M2Physics/GroundCharacterController.h",
    "old": "  std::uint32_t maxSubsteps = 8;",
    "neu": "  std::uint32_t maxSubsteps = 8;\n  // Opt-in: use walkable tread edges for bounded downward transitions.\n  bool detailedStairDescent = false;"
  },
  {
    "p": "M2PhysicsLib/include/M2Physics/PhysicsWorld.h",
    "old": "                                          bool ignoreSeparatingContact = false) const;",
    "neu": "                                          bool ignoreSeparatingContact = false,\n                                          bool allowWalkableEdgeSupport = false) const;"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "                                        bool ignoreSeparatingContact) const {",
    "neu": "                                        bool ignoreSeparatingContact,\n                                        bool allowWalkableEdgeSupport) const {"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "                      const Vec3 &center, float halfHeight)\n        : m_minZ(minZ), m_separating(separating), m_direction(direction),\n          m_center(center), m_halfHeight(halfHeight) {}",
    "neu": "                      const Vec3 &center, float halfHeight, bool allowEdge)\n        : m_minZ(minZ), m_separating(separating), m_direction(direction),\n          m_center(center), m_halfHeight(halfHeight), m_allowEdge(allowEdge) {}"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "      if(n.z<m_minZ)return;\n      if(m_minZ>=0.0f && m_direction.z<0.0f){",
    "neu": "      // A separating normal at a convex tread edge may be steeper than\n      // the actual walkable triangle. Only the opt-in downward query may\n      // accept this; still require a real upward geometric face below.\n      const bool edgeQuery=m_allowEdge&&m_minZ>=0.0f&&m_direction.z<0.0f;\n      if(n.z<m_minZ&&(!edgeQuery||n.z<0.05f))return;\n      if(m_minZ>=0.0f && m_direction.z<0.0f){"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "    Vec3 m_center;float m_halfHeight;\n  } collector(minimumNormalZ,ignoreSeparatingContact,directionAndLength,center,halfHeight);",
    "neu": "    Vec3 m_center;float m_halfHeight;bool m_allowEdge;\n  } collector(minimumNormalZ,ignoreSeparatingContact,directionAndLength,center,halfHeight,allowWalkableEdgeSupport);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    auto support = [&](const Vec3 &start, float distance, Vec3 &out, Vec3 &normal) {",
    "neu": "    auto support = [&](const Vec3 &start, float distance, Vec3 &out, Vec3 &normal,\n                       bool allowEdge=false) {"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "          m_profile.radiusCm,{0,0,-distance},QueryMask::Ground,slopeCos);",
    "neu": "          m_profile.radiusCm,{0,0,-distance},QueryMask::Ground,slopeCos,false,allowEdge);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "      const float skin=m_profile.skinWidthCm/std::max(slopeCos,ground.normal.z);",
    "neu": "      // At an edge vertical lift must provide clearance along the actual\n      // contact normal; the ordinary slope clamp is too small there.\n      const float skin=m_profile.skinWidthCm/std::max(allowEdge?0.05f:slopeCos,ground.normal.z);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "      if(ground.fraction<=1.0e-5f){\n        // A fraction-zero shape hit",
    "neu": "      if(ground.fraction<=1.0e-5f){\n        if(allowEdge)return false; // no inferred height from initial overlap\n        // A fraction-zero shape hit"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    if (supported) {\n      if(!steppedThisSubstep)candidate=landing;",
    "neu": "    if(!supported && horizontal && m_profile.detailedStairDescent){\n      // Strict fallback after the normal support checks fail (also idle on\n      // an edge, to avoid losing grounded between movement ticks). The XY path\n      // has already been swept against blockers. Require a lower walkable\n      // floor beneath the candidate, within the original drop envelope.\n      const float half=m_profile.cylinderHalfHeightCm+m_profile.radiusCm;\n      const float oldFeet=before.z-half-m_profile.skinWidthCm;\n      const Vec3 origin{candidate.x,candidate.y,before.z-m_profile.cylinderHalfHeightCm};\n      const auto lower=m_world.RayCast(origin,{0,0,-(m_profile.radiusCm+probeDistance+m_profile.skinWidthCm)},\n                                     QueryMask::Ground);\n      const float drop=oldFeet-lower.position.z;\n      if(lower.hit&&lower.fraction>1.0e-5f&&lower.normal.z>=slopeCos&&\n         drop>0.1f&&drop<=probeDistance+0.01f){\n        // Start a little above the current capsule to get a positive cast\n        // fraction, but never sweep through a ceiling or other blocker.\n        const float up=std::min(5.0f,m_profile.maxStepUpCm);\n        const auto ceiling=m_world.ShapeCastCapsule(candidate,m_profile.cylinderHalfHeightCm,\n            m_profile.radiusCm,{0,0,up},blockers,-2.0f,true);\n        const float lift=ceiling.hit?std::max(0.0f,up*ceiling.fraction-m_profile.skinWidthCm):up;\n        Vec3 edgeLanding{},edgeNormal{};\n        if(support(Add(candidate,{0,0,lift}),lift+probeDistance,edgeLanding,edgeNormal,true)&&\n           edgeLanding.z<=before.z+0.01f&&\n           !m_world.CapsuleOverlaps(edgeLanding,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers)){\n          // Check the downward path as well, including blocker-only faces.\n          const float dz=edgeLanding.z-candidate.z;\n          const auto obstruction=m_world.ShapeCastCapsule(candidate,m_profile.cylinderHalfHeightCm,\n              m_profile.radiusCm,{0,0,dz},blockers,-2.0f,true);\n          if(std::abs(dz)<=0.01f||!obstruction.hit||obstruction.fraction>=0.999f){\n            landing=edgeLanding;supportNormal=edgeNormal;supported=true;\n          }\n        }\n      }\n    }\n    if (supported) {\n      if(!steppedThisSubstep)candidate=landing;"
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
if(!modified.length){console.log('[OK] Detailed stair descent fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-stair-descent-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Detailed stair descent fix installed; backup '+backup);
console.log('Rebuild the editor physics DLL and replay tests. No editor EXE change.');
