// GPL-3.0. Apply after asset workspace; editor test checkout ONLY.
'use strict';
const fs=require('node:fs'),path=require('node:path');
if(!process.argv[2])throw Error('Usage: node tools/install-playtest-motion.js <AC_work-editor-test>');
const root=fs.realpathSync(process.argv[2]);
if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
const edits=[
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        ULONGLONG m_playTick=0;",
    "neu": "        double m_playTick=0.0,m_playLastBlockedLog=0.0;\n        AmphyEditor::PhysicsPlayState m_playPrevious{},m_playDisplay{};\n        const char* m_playPauseReason=\"\";"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.h",
    "old": "        bool PlaytestActive() const { return m_playActive; }",
    "neu": "        bool PlaytestActive() const { return m_playActive; }\n        const char* PlaytestPauseReason() const { return m_playPauseReason; }"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "#include <cmath>",
    "neu": "#include <cmath>\n#include <chrono>\nnamespace {\ndouble PlaytestNowSeconds() {\n    return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();\n}\n}"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    m_playActive=true;m_playTick=GetTickCount64();m_playAccumulator=0;",
    "neu": "    m_playActive=true;m_playTick=PlaytestNowSeconds();m_playAccumulator=0;\n    m_playPrevious=m_playDisplay=m_playState;m_playPauseReason=\"\";m_playLastBlockedLog=0.0;"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const D3DXVECTOR3 target(m_playState.x,-m_playState.y,m_playState.z+20.0f);",
    "neu": "    const D3DXVECTOR3 target(m_playDisplay.x,-m_playDisplay.y,m_playDisplay.z+20.0f);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const auto now=GetTickCount64();\n    const float dt=(std::min)(0.1f,static_cast<float>(now-m_playTick)*0.001f);\n    m_playTick=now;\n    if(!view||::GetFocus()!=view->GetSafeHwnd()||\n       ::GetForegroundWindow()!=::GetAncestor(view->GetSafeHwnd(),GA_ROOT))\n    {EndPlaytestOrbit();m_playAccumulator=0;m_playMoving=false;return;}",
    "neu": "    const double now=PlaytestNowSeconds();\n    const float dt=(std::max)(0.0f,(std::min)(0.1f,static_cast<float>(now-m_playTick)));\n    m_playTick=now;\n    const auto pause=[&](const char* reason){\n        m_playPauseReason=reason;m_playAccumulator=0;m_playMoving=false;\n        m_playPrevious=m_playDisplay=m_playState;\n        UpdatePlaytestVisual();FollowPlaytestCamera();\n    };\n    // MFC/ImGui may move focus within the main HWND. Only pause when the\n    // main editor loses foreground, or an active UI control consumes input.\n    if(!view||::GetForegroundWindow()!=::GetAncestor(view->GetSafeHwnd(),GA_ROOT))\n    {EndPlaytestOrbit();pause(\"Paused: click the main scene to resume\");return;}"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    if(m_playInputBlocked){m_playAccumulator=0;m_playMoving=false;UpdatePlaytestVisual();return;}",
    "neu": "    if(m_playInputBlocked){pause(\"Paused: active UI control\");return;}\n    m_playPauseReason=\"\";"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    while(m_playAccumulator>=step){\n        if(!m_physicsBridge.PlayStep",
    "neu": "    while(m_playAccumulator>=step){\n        m_playPrevious=m_playState;\n        if(!m_physicsBridge.PlayStep"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    UpdatePlaytestVisual();\n    FollowPlaytestCamera();\n}\nvoid CSceneMap::SetPlaytestSpeed",
    "neu": "    if(stepped&&len>0.0f&&now-m_playLastBlockedLog>=0.75&&\n       ((m_playState.flags&(AmphyEditor::PlayBlocked|AmphyEditor::PlayDropRejected))||\n        std::hypot(m_playState.x-oldX,m_playState.y-oldY)<0.05f)){\n        m_playLastBlockedLog=now;\n        TraceError(\"Playtest motion: pos=(%.2f,%.2f,%.2f) velocity=(%.2f,%.2f) applied=(%.2f,%.2f) flags=%u\",\n            m_playState.x,m_playState.y,m_playState.z,vx,vy,m_playState.x-oldX,m_playState.y-oldY,\n            static_cast<unsigned>(m_playState.flags));\n    }\n    // Interpolate completed physics ticks, never extrapolate through walls.\n    const float alpha=(std::max)(0.0f,(std::min)(1.0f,m_playAccumulator/step));\n    m_playDisplay=m_playState;\n    m_playDisplay.x=m_playPrevious.x+(m_playState.x-m_playPrevious.x)*alpha;\n    m_playDisplay.y=m_playPrevious.y+(m_playState.y-m_playPrevious.y)*alpha;\n    m_playDisplay.z=m_playPrevious.z+(m_playState.z-m_playPrevious.z)*alpha;\n    UpdatePlaytestVisual();\n    FollowPlaytestCamera();\n}\nvoid CSceneMap::SetPlaytestSpeed"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const float feet=m_playState.z-m_playState.radius-m_playState.halfHeight-m_playState.skin;\n    m_playVisual->SetPosition(m_playState.x,-m_playState.y,feet);",
    "neu": "    const float feet=m_playDisplay.z-m_playDisplay.radius-m_playDisplay.halfHeight-m_playDisplay.skin;\n    m_playVisual->SetPosition(m_playDisplay.x,-m_playDisplay.y,feet);"
  },
  {
    "p": "WorldEditor/Scene/SceneMap.cpp",
    "old": "    const float x=m_playState.x,y=-m_playState.y,z=m_playState.z;",
    "neu": "    const float x=m_playDisplay.x,y=-m_playDisplay.y,z=m_playDisplay.z;"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantCaptureKeyboard);",
    "neu": "        scene->SetPlaytestInputBlocked(ImGui::GetIO().WantTextInput||ImGui::IsAnyItemActive());"
  },
  {
    "p": "WorldEditor/ModernUI/ModernUI.cpp",
    "old": "            ImGui::Text(\"Feet Z: %.1f cm\",p.z-p.radius-p.halfHeight-p.skin);",
    "neu": "            ImGui::Text(\"Feet Z: %.1f cm\",p.z-p.radius-p.halfHeight-p.skin);\n            if(*scene->PlaytestPauseReason())ImGui::TextWrapped(\"%s\",scene->PlaytestPauseReason());"
  },
  {
    "p": "M2PhysicsLib/include/M2Physics/PhysicsWorld.h",
    "old": "                                          QueryMask mask = QueryMask::All) const;",
    "neu": "                                          QueryMask mask = QueryMask::All,\n                                          float minimumNormalZ = -2.0f,\n                                          bool ignoreSeparatingContact = false) const;"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "                                        QueryMask mask) const {\n  QueryHit output;\n  if (!m_impl->initialized || halfHeight <= 0.0f || radius <= 0.0f)",
    "neu": "                                        QueryMask mask, float minimumNormalZ,\n                                        bool ignoreSeparatingContact) const {\n  QueryHit output;\n  if (!m_impl->initialized || halfHeight <= 0.0f || radius <= 0.0f)"
  },
  {
    "p": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "  JPH::ClosestHitCollisionCollector<JPH::CastShapeCollector> collector;\n  const QueryLayerFilter filter(mask);\n  m_impl->physicsSystem->GetNarrowPhaseQuery().CastShape(\n      cast, {}, JPH::RVec3::sZero(), collector, {}, filter);",
    "neu": "  // Filter before early-out so a wall/edge cannot hide a valid floor hit.\n  class FilteredCollector final : public JPH::ClosestHitCollisionCollector<JPH::CastShapeCollector> {\n  public:\n    FilteredCollector(float minZ, bool separating, const Vec3 &direction)\n        : m_minZ(minZ), m_separating(separating), m_direction(direction) {}\n    void AddHit(const JPH::ShapeCastResult &hit) override {\n      const auto axis=hit.mPenetrationAxis;\n      if(axis.LengthSq()<=1.0e-20f)return;\n      const auto n=FromJoltNormal(-axis.Normalized());\n      if(n.z<m_minZ)return;\n      const float dot=n.x*m_direction.x+n.y*m_direction.y+n.z*m_direction.z;\n      const float length=std::sqrt(m_direction.x*m_direction.x+m_direction.y*m_direction.y+m_direction.z*m_direction.z);\n      // A zero-fraction contact that is tangent or separating must not\n      // arrest horizontal motion along the floor or away from a wall.\n      if(m_separating && hit.mFraction<=1.0e-5f && dot>=-1.0e-4f*length)return;\n      JPH::ClosestHitCollisionCollector<JPH::CastShapeCollector>::AddHit(hit);\n    }\n  private:\n    float m_minZ;bool m_separating;Vec3 m_direction;\n  } collector(minimumNormalZ,ignoreSeparatingContact,directionAndLength);\n  const QueryLayerFilter filter(mask);\n  m_impl->physicsSystem->GetNarrowPhaseQuery().CastShape(\n      cast, {}, JPH::RVec3::sZero(), collector, {}, filter);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    Vec3 candidate = Add(before, step);\n    const QueryHit hit = m_world.ShapeCastCapsule(",
    "neu": "    Vec3 candidate = Add(before, step);\n    bool steppedThisSubstep = false;\n    const auto blockers=QueryMask::Blocker | QueryMask::Kinematic;\n    // ShapeCast reports the contact point on the *other* shape, not the\n    // capsule center. At an edge or slope these are not vertically aligned.\n    auto support = [&](const Vec3 &start, float distance, Vec3 &out, Vec3 &normal) {\n      if(distance<=0.0f)return false;\n      const auto ground=m_world.ShapeCastCapsule(start,m_profile.cylinderHalfHeightCm,\n          m_profile.radiusCm,{0,0,-distance},QueryMask::Ground,slopeCos);\n      if(!ground.hit)return false;\n      out=start;\n      out.z-=distance*std::clamp(ground.fraction,0.0f,1.0f);\n      out.z+=m_profile.skinWidthCm/std::max(slopeCos,ground.normal.z);\n      normal=ground.normal;\n      return out.z<=before.z+m_profile.maxStepUpCm+m_profile.skinWidthCm+0.01f &&\n             out.z>=before.z-m_profile.maxStepDownCm-m_profile.groundSnapCm-0.01f;\n    };\n    Vec3 supportNormal{0,0,1};\n    const QueryHit hit = m_world.ShapeCastCapsule("
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "            : (QueryMask::Blocker | QueryMask::Kinematic));",
    "neu": "            : blockers, -2.0f, std::abs(step.z)<0.01f);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "                              std::abs(step.z) < 0.01f && hit.normal.z < slopeCos &&\n                              !m_world.CapsuleOverlaps(\n                                  raised, m_profile.cylinderHalfHeightCm,\n                                  m_profile.radiusCm,\n                                  QueryMask::Blocker | QueryMask::Kinematic);",
    "neu": "                              std::abs(step.z) < 0.01f &&\n                              !m_world.ShapeCastCapsule(before,m_profile.cylinderHalfHeightCm,\n                                  m_profile.radiusCm,{0,0,m_profile.maxStepUpCm},blockers,-2.0f,true).hit &&\n                              !m_world.CapsuleOverlaps(\n                                  raised, m_profile.cylinderHalfHeightCm,\n                                  m_profile.radiusCm, blockers);"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "            QueryMask::Blocker | QueryMask::Kinematic);\n        if (!raisedHit.hit) {\n          const Vec3 across = Add(raised, horizontal);\n          const QueryHit down = m_world.ShapeCastCapsule(\n              across, m_profile.cylinderHalfHeightCm,\n              m_profile.radiusCm,\n              {0, 0, -(m_profile.maxStepUpCm + m_profile.groundSnapCm)},\n              QueryMask::Ground);\n          if (down.hit && down.normal.z >= slopeCos) {\n            candidate.z = down.position.z + m_profile.cylinderHalfHeightCm +\n                          m_profile.radiusCm + m_profile.skinWidthCm;\n            candidate.x = across.x;\n            candidate.y = across.y;\n            result.steppedUp = true;\n          }\n        }",
    "neu": "            blockers,-2.0f,true);\n        if (!raisedHit.hit) {\n          const Vec3 across = Add(raised, horizontal);\n          Vec3 landing{};\n          if (support(across,m_profile.maxStepUpCm+m_profile.groundSnapCm,landing,supportNormal) &&\n              !m_world.CapsuleOverlaps(landing,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers)) {\n            candidate=landing;\n            steppedThisSubstep=true;\n            result.steppedUp|=landing.z>before.z+0.1f;\n          }\n        }"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "      if (!result.steppedUp && hit.normal.z < slopeCos) {",
    "neu": "      if (!steppedThisSubstep && hit.normal.z < slopeCos) {"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "        const Vec3 slide = Subtract(remainder, Scale(hit.normal, Dot(remainder, hit.normal)));\n        const QueryHit slideHit = m_world.ShapeCastCapsule(\n            candidate, m_profile.cylinderHalfHeightCm,\n            m_profile.radiusCm, slide,\n            QueryMask::Blocker | QueryMask::Kinematic);\n        if (!slideHit.hit)\n          candidate = Add(candidate, slide);",
    "neu": "        Vec3 slide = Subtract(remainder, Scale(hit.normal, std::min(0.0f,Dot(remainder, hit.normal))));\n        if(std::abs(step.z)<0.01f)slide.z=0.0f;\n        const QueryHit slideHit = m_world.ShapeCastCapsule(\n            candidate, m_profile.cylinderHalfHeightCm,\n            m_profile.radiusCm, slide, blockers,-2.0f,true);\n        if (!slideHit.hit)\n          candidate = Add(candidate, slide);\n        else if(slideHit.fraction>0.0f)\n          candidate=Add(candidate,Scale(slide,std::max(0.0f,slideHit.fraction-0.002f)));"
  },
  {
    "p": "M2PhysicsLib/src/GroundCharacterController.cpp",
    "old": "    const float probeDistance = m_profile.maxStepDownCm + m_profile.groundSnapCm;\n    const QueryHit ground = m_world.ShapeCastCapsule(\n        candidate, m_profile.cylinderHalfHeightCm,\n        m_profile.radiusCm, {0, 0, -probeDistance}, QueryMask::Ground);\n    if (ground.hit && ground.normal.z >= slopeCos) {\n      candidate.z = ground.position.z + m_profile.cylinderHalfHeightCm +\n                    m_profile.radiusCm + m_profile.skinWidthCm;\n      result.state.grounded = true;\n      result.state.groundNormal = ground.normal;\n    } else if (std::abs(step.x) > 0.0f || std::abs(step.y) > 0.0f) {\n      candidate = before;\n      result.state.grounded = initial.grounded;",
    "neu": "    const float probeDistance = m_profile.maxStepDownCm + m_profile.groundSnapCm;\n    const bool horizontal=std::abs(step.z)<0.01f;\n    Vec3 landing{};\n    bool supported=steppedThisSubstep;\n    if(!supported && horizontal && m_profile.maxStepUpCm>0.0f){\n      // Probe from above the candidate when clear: also handles Ground-only\n      // stair risers, where the horizontal blocker sweep has no hit.\n      const float up=m_profile.maxStepUpCm;\n      const auto ceiling=m_world.ShapeCastCapsule(candidate,m_profile.cylinderHalfHeightCm,\n          m_profile.radiusCm,{0,0,up},blockers,-2.0f,true);\n      const float lift=ceiling.hit?std::max(0.0f,up*ceiling.fraction-m_profile.skinWidthCm):up;\n      supported=support(Add(candidate,{0,0,lift}),lift+probeDistance,landing,supportNormal);\n      if(supported && m_world.CapsuleOverlaps(landing,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers))\n          supported=false;\n    }\n    if(!supported){\n      supported=support(candidate,probeDistance,landing,supportNormal);\n      if(supported && horizontal &&\n         m_world.CapsuleOverlaps(landing,m_profile.cylinderHalfHeightCm,m_profile.radiusCm,blockers))\n          supported=false;\n    }\n    if (supported) {\n      if(!steppedThisSubstep)candidate=landing;\n      result.state.grounded = true;\n      result.state.groundNormal = supportNormal;\n    } else if (std::abs(step.x) > 0.0f || std::abs(step.y) > 0.0f) {\n      candidate = before;\n      // Preserve the last accepted substep's ground state, not the frame's initial state.\n"
  },
  {
    "p": "M2PhysicsLib/tests/GroundCharacterControllerTests.cpp",
    "old": "  std::cout << \"Ground character controller tests passed\\n\";",
    "neu": "  {\n    // Ground-only stair flights meet a separate terrain mesh at each end.\n    auto world=MakeWorld();\n    world.AddStaticBox({0,0,-10},{1000,300,10},{},CollisionRole::Ground);\n    world.AddStaticBox({-120,0,10},{40,100,10},{},CollisionRole::Ground);\n    world.AddStaticBox({-40,0,20},{40,100,20},{},CollisionRole::Ground);\n    world.AddStaticBox({40,0,20},{40,100,20},{},CollisionRole::Ground);\n    world.AddStaticBox({120,0,10},{40,100,10},{},CollisionRole::Ground);\n    GroundCharacterController controller(world);\n    auto state=OnGround(-220);\n    for(int i=0;i<264;++i)\n      state=controller.SimulateVelocity(state,{100,0,0},1.0f/60.0f).state;\n    Check(state.grounded&&Near(state.positionCm.x,220,2)&&Near(state.positionCm.z,90.5f,1),\n          \"forward stairs and terrain exit failed\");\n    for(int i=0;i<264;++i)\n      state=controller.SimulateVelocity(state,{-100,0,0},1.0f/60.0f).state;\n    Check(state.grounded&&Near(state.positionCm.x,-220,2)&&Near(state.positionCm.z,90.5f,1),\n          \"reverse stairs and terrain exit failed\");\n  }\n  {\n    // Triangle-mesh terrain, ramp, platform and descent as separate bodies.\n    // CCW in map XYZ gives upward normals; the engine's basis is a rotation.\n    auto world=MakeWorld();\n    auto strip=[&](float x0,float z0,float x1,float z1,CollisionRole role){\n      Vec3 a{x0,-150,z0},b{x1,-150,z1},c{x1,150,z1},d{x0,150,z0};\n      Check(world.AddStaticTriangleMesh({{a,b,c},{a,c,d}},role).IsValid(),\"strip creation\");\n    };\n    strip(-500,0,-180,0,CollisionRole::Ground);\n    strip(-180,0,-60,40,CollisionRole::GroundAndBlocker);\n    strip(-60,40,60,40,CollisionRole::GroundAndBlocker);\n    strip(60,40,180,0,CollisionRole::GroundAndBlocker);\n    strip(180,0,500,0,CollisionRole::Ground);\n    GroundCharacterController controller(world);\n    auto state=OnGround(-250);\n    for(int i=0;i<300;++i)\n      state=controller.SimulateVelocity(state,{100,0,0},1.0f/60.0f).state;\n    Check(state.grounded&&Near(state.positionCm.x,250,2)&&Near(state.positionCm.z,90.5f,1),\n          \"forward mesh slope and terrain seam failed\");\n    for(int i=0;i<300;++i)\n      state=controller.SimulateVelocity(state,{-100,0,0},1.0f/60.0f).state;\n    Check(state.grounded&&Near(state.positionCm.x,-250,2)&&Near(state.positionCm.z,90.5f,1),\n          \"reverse mesh slope and terrain seam failed\");\n  }\n  std::cout << \"Ground character controller tests passed\\n\";"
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
if(!modified.length){console.log('[OK] Playtest motion fix already installed');process.exit(0);}
const backup=fs.mkdtempSync(path.join(root,'amphy-playtest-motion-backup-'));
const manifest=[];
for(const [file,e] of modified){
 const dest=path.join(backup,String(manifest.length)+'.bak');
 fs.writeFileSync(dest,e.original);manifest.push({path:file,backup:dest});
}
fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
try{for(const [file,e] of modified)fs.writeFileSync(file,Buffer.from(e.source,'latin1'));}
catch(err){for(const [file,e] of modified)fs.writeFileSync(file,e.original);throw err;}
console.log('[OK] Playtest motion fix installed; backup '+backup);
console.log('Rebuild native tools and WorldEditor; run native controller tests before deployment.');
