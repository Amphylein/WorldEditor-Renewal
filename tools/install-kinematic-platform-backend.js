// GPL-3.0. Isolated editor checkout only; native M2 metadata required.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "M2PhysicsLib/include/M2Physics/PhysicsWorld.h",
    "old": "  bool MoveKinematic(BodyHandle body, const Vec3 &target,",
    "new": "  BodyHandle AddKinematicHull(const std::vector<Vec3>& vertices, const Vec3& center,\n                              const Quaternion& rotation = {});\n  bool MoveKinematic(BodyHandle body, const Vec3 &target,"
  },
  {
    "path": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "#include <Jolt/Physics/Collision/Shape/MeshShape.h>",
    "new": "#include <Jolt/Physics/Collision/Shape/MeshShape.h>\n#include <Jolt/Physics/Collision/Shape/ConvexHullShape.h>"
  },
  {
    "path": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "      bit = static_cast<std::uint8_t>(QueryMask::Kinematic);",
    "new": "      bit = static_cast<std::uint8_t>(QueryMask::Kinematic) |\n            static_cast<std::uint8_t>(QueryMask::Ground);"
  },
  {
    "path": "M2PhysicsLib/src/PhysicsWorld.cpp",
    "old": "bool PhysicsWorld::MoveKinematic(BodyHandle body, const Vec3 &target,",
    "new": "BodyHandle PhysicsWorld::AddKinematicHull(const std::vector<Vec3>& vertices,\n                                        const Vec3& center,const Quaternion& rotation) {\n  if(!m_impl->initialized||vertices.size()<4||vertices.size()>2048)return {};\n  JPH::Array<JPH::Vec3> points;\n  points.reserve(vertices.size());\n  for(const auto& v:vertices){\n    if(!std::isfinite(v.x)||!std::isfinite(v.y)||!std::isfinite(v.z))return {};\n    points.push_back(ToJoltDirection(v));\n  }\n  JPH::ConvexHullShapeSettings settings(points,0.f);\n  settings.mHullTolerance=0.0001f;\n  auto result=settings.Create();\n  if(result.HasError())return {};\n  return m_impl->AddBody(result.Get(),center,rotation,JPH::EMotionType::Kinematic,\n                         CollisionLayers::Kinematic);\n}\n\nbool PhysicsWorld::MoveKinematic(BodyHandle body, const Vec3 &target,"
  },
  {
    "path": "M2PhysicsLib/include/M2Physics/PhysicsFacade.h",
    "old": "  [[nodiscard]] const PhysicsWorld *GetReadyWorld() const noexcept;",
    "new": "  [[nodiscard]] const PhysicsWorld *GetReadyWorld() const noexcept;\n  [[nodiscard]] PhysicsWorld *GetEditorKinematicWorld() noexcept;"
  },
  {
    "path": "M2PhysicsLib/src/PhysicsFacade.cpp",
    "old": "const PhysicsWorld *RuntimePhysicsFacade::GetReadyWorld() const noexcept {",
    "new": "PhysicsWorld *RuntimePhysicsFacade::GetEditorKinematicWorld() noexcept {\n  return m_impl->state == ActivationState::Ready ? &m_impl->world : nullptr;\n}\nconst PhysicsWorld *RuntimePhysicsFacade::GetReadyWorld() const noexcept {"
  }
];
function patchFiles(sources){
 const result={...sources};for(const e of edits)result[e.path]=patchText(result[e.path],e);return result;
}
function main(){
 if(!process.argv[2])throw Error('Usage: node tools/install-kinematic-platform-backend.js <AC_work-editor-test> [--check]');
 const root=fs.realpathSync(process.argv[2]);
 if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
 const metadata=path.join(root,'metin2_client','Srcs','Client','EterGrnLib','NativeM2Platform.h');
 if(!fs.existsSync(metadata)||!fs.readFileSync(metadata,'utf8').includes('SampleLoop('))throw Error('Update native M2 GR2 metadata first');
 const sources={},files={};
 for(const e of edits){
  const file=fs.realpathSync(path.join(root,e.path));
  if(path.relative(root,file).startsWith('..'))throw Error('Path escapes checkout');
  files[e.path]=file;sources[e.path]=fs.readFileSync(file,'latin1');
 }
 const out=patchFiles(sources);
 if(process.argv.includes('--check')){console.log('Platform backend preflight OK');return;}
 const changed=Object.keys(out).filter(p=>out[p]!==sources[p]);
 if(!changed.length){console.log('Already installed');return;}
 const backup=fs.mkdtempSync(path.join(root,'.amphy-platform-backup-'));
 for(const p of changed){const target=path.join(backup,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,sources[p],'latin1');}
 try{for(const p of changed)fs.writeFileSync(files[p],out[p],'latin1');}
 catch(error){for(const p of changed)fs.writeFileSync(files[p],sources[p],'latin1');throw error;}
 console.log('Platform backend installed. Backup: '+backup);
}
if(require.main===module)main();
module.exports={edits,patchFiles};
