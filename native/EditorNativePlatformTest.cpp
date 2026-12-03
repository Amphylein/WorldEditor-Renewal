#include "EditorNativePlatform.h"
#include <iostream>
using namespace AmphyEditor::Platform;
void check(bool value,const char* message){if(!value)throw std::runtime_error(message);}
int main(){
 try{
  Track t;t.info.sourceBoneIndex=1;t.info.clipName="M2_1_0";t.info.durationSeconds=8;
  t.info.staticTriangles=24;t.info.movingTriangles=12;t.info.collisionFlags=3;
  t.info.keys={{0,{0,0,0}},{1,{0,0,0}},{4,{0,0,400}},{5,{0,0,400}},{8,{0,0,0}}};
  check(t.info.Validate(),"metadata");
  const double times[]={0,1,2.5,4,5,6.5,8,10.5};const float heights[]={0,0,200,400,400,200,0,200};
  for(unsigned i=0;i<8;++i){Vec3 d;float phase=0;check(Sample(t,times[i],d,phase)&&std::abs(d.z-heights[i])<.001f,"phase");}
  A::Shape shape;shape.id=1;shape.vertices={{-100,-100,-10},{100,-100,-10},{100,100,-10},{-100,100,-10},{-100,-100,0},{100,-100,0},{100,100,0},{-100,100,0}};
  shape.indices={0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7};
  A::Scene scene;scene.assets={{1,"platform",{shape}}};scene.instances={{1,1,1,{}}};
  check(ConvexVertices(scene,12).size()==8,"closed hull");
  scene.instances[0].uniformScale=1.5f;
  bool scaledRejected=false;try{ConvexVertices(scene,12);}catch(...){scaledRejected=true;}
  check(scaledRejected,"scaled moving hull rejected");scene.instances[0].uniformScale=1.f;
  scene.assets[0].shapes[0].indices.resize(33);
  bool rejected=false;try{ConvexVertices(scene,11);}catch(...){rejected=true;}check(rejected,"open hull rejected");
  std::cout<<"Native M2 platform sampling and closed hull validation passed\n";return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
