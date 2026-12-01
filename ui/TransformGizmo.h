// GPL-3.0. World-axis translation and authored Euler rotation; one transaction on release.
// No map changes during preview. Keeps existing physics invalidation and undo.
#pragma once
#include "ObjectTransforms.h"
#include "TransformGizmoMath.h"
#include <algorithm>
namespace AmphyGizmo {
using namespace AmphyGizmoMath;
inline constexpr int RingSamples=49;
constexpr double Pi=3.14159265358979323846;
struct Layout {
 CPoint center{0,0},tips[3]{CPoint(0,0),CPoint(0,0),CPoint(0,0)};
 bool visible[3]{};
 bool rotation=false,ringVisible[3][RingSamples]{};
 CPoint ring[3][RingSamples];
 D3DXVECTOR3 normal[3],u[3],v[3];
 float radius=0;
 D3DXVECTOR3 pivot{},ends[3]{};
 D3DXMATRIX vp{},inverse{};
 CRect client{0,0,0,0};
 Layout(){
  pivot=D3DXVECTOR3(0,0,0);
  D3DXMatrixIdentity(&vp);D3DXMatrixIdentity(&inverse);
  for(int a=0;a<3;++a){
   ends[a]=normal[a]=u[a]=v[a]=D3DXVECTOR3(0,0,0);
   for(int j=0;j<RingSamples;++j)ring[a][j]=CPoint(0,0);
  }
 }
};
struct Drag {
 CSceneMap* scene=nullptr;
 CMapManagerAccessor* map=nullptr;
 unsigned long long generation=0;
 AmphyObjectTransform::Selection selection;
 Layout layout{};
 int axis=-1;
 double start=0,delta=0,grid=0,lastAngle=0,angleAccum=0;
};
inline Drag drag;
inline bool enabled=true;
inline bool snapping=false,rotate=false;
inline float gridCm=100.f,gridDegrees=15.f;
inline const char* status="Select an object, then drag an axis.";
inline D3DXVECTOR3 axisVector(int a){return D3DXVECTOR3(a==0?1.f:0.f,a==1?1.f:0.f,a==2?1.f:0.f);}
inline Vec vec(const D3DXVECTOR3& v){return {v.x,v.y,v.z};}
inline bool Project(const D3DXVECTOR3& p,const Layout& l,CPoint& result,bool onScreen){
 D3DXVECTOR4 in(p.x,p.y,p.z,1.f),out;
 D3DXVec4Transform(&out,&in,&l.vp);
 if(!std::isfinite(out.w)||out.w<=1e-4f||!std::isfinite(out.z)||out.z<0||out.z>out.w)return false;
 const double x=out.x/out.w,y=out.y/out.w;
 if(!std::isfinite(x)||!std::isfinite(y)||std::abs(x)>8||std::abs(y)>8||
    (onScreen&&(std::abs(x)>1||std::abs(y)>1)))return false;
 result=CPoint(static_cast<LONG>((x+1)*.5*l.client.Width()),static_cast<LONG>((1-y)*.5*l.client.Height()));
 return true;
}
inline bool MakeLayout(const AmphyObjectTransform::Selection& selected,const D3DXMATRIX& vp,const CRect& client,Layout& l){
 if(selected.empty()||client.Width()<=0||client.Height()<=0)return false;
 l=Layout{};l.vp=vp;l.client=client;l.rotation=rotate;
 if(l.rotation&&selected.size()!=1)return false;
 for(int a=0;a<3;++a)for(int j=0;j<RingSamples;++j)l.ring[a][j]=CPoint(0,0);
 if(!D3DXMatrixInverse(&l.inverse,nullptr,&vp))return false;
 double x=0,y=0,z=0;
 for(const auto& item:selected){x+=item.transform[0];y+=item.transform[1];z+=item.transform[2]+item.transform[3];}
 const double count=static_cast<double>(selected.size());
 l.pivot=D3DXVECTOR3(float(x/count),float(y/count),float(z/count));
 if(!Project(l.pivot,l,l.center,true))return false;
 // Measure local projection scale and choose a shared world-axis length
 // that projects to roughly 85 pixels in the longest visible direction.
 D3DXVECTOR4 in(l.pivot.x,l.pivot.y,l.pivot.z,1),clip;
 D3DXVec4Transform(&clip,&in,&vp);
 const float probe=(std::max)(1.f,std::abs(clip.w)*.01f);
 double longest=0;
 for(int a=0;a<3;++a){
  CPoint tip;
  if(Project(l.pivot+axisVector(a)*probe,l,tip,false))
   longest=(std::max)(longest,std::hypot(double(tip.x-l.center.x),double(tip.y-l.center.y)));
 }
 if(longest<1)return false;
 const float length=float((std::max)(1.,(std::min)(100000.,double(probe)*85./longest)));
 bool any=false;
 if(l.rotation){
  // D3DXMatrixRotationYawPitchRoll composes Rz(roll), Rx(pitch), Ry(yaw).
  // Rings represent the actual editable Euler channels, not a fictional
  // world-axis rotation of a group about its centroid.
  const auto& t=selected.front().transform;
  D3DXMATRIX ry,rx,rxy;
  D3DXMatrixRotationY(&ry,D3DXToRadian(t[4]));
  D3DXMatrixRotationX(&rx,D3DXToRadian(t[5]));
  D3DXMatrixMultiply(&rxy,&rx,&ry);
  l.normal[0]=axisVector(0);D3DXVec3TransformNormal(&l.normal[0],&l.normal[0],&ry);
  l.normal[1]=axisVector(1);
  l.normal[2]=axisVector(2);D3DXVec3TransformNormal(&l.normal[2],&l.normal[2],&rxy);
  l.radius=length*.8f;
  for(int a=0;a<3;++a){
   const auto ref=std::abs(l.normal[a].z)<.9f?axisVector(2):axisVector(1);
   D3DXVec3Cross(&l.u[a],&ref,&l.normal[a]);D3DXVec3Normalize(&l.u[a],&l.u[a]);
   D3DXVec3Cross(&l.v[a],&l.normal[a],&l.u[a]);D3DXVec3Normalize(&l.v[a],&l.v[a]);
   for(int j=0;j<RingSamples;++j){
    const double angle=2*Pi*j/(RingSamples-1);
    const auto p=l.pivot+(l.u[a]*float(std::cos(angle))+l.v[a]*float(std::sin(angle)))*l.radius;
    l.ringVisible[a][j]=Project(p,l,l.ring[a][j],true);
    if(j&&l.ringVisible[a][j]&&l.ringVisible[a][j-1])any=true;
   }
  }
  return any;
 }
 for(int a=0;a<3;++a){
  l.ends[a]=l.pivot+axisVector(a)*length;
  l.visible[a]=Project(l.ends[a],l,l.tips[a],true)&&
      std::hypot(double(l.tips[a].x-l.center.x),double(l.tips[a].y-l.center.y))>=22;
  any=any||l.visible[a];
 }
 return any;
}
inline bool RayParameter(const Layout& l,int a,CPoint mouse,double& result){
 const float x=2.f*mouse.x/l.client.Width()-1.f,y=1.f-2.f*mouse.y/l.client.Height();
 D3DXVECTOR3 n(x,y,0),f(x,y,1);
 D3DXVec3TransformCoord(&n,&n,&l.inverse);
 D3DXVec3TransformCoord(&f,&f,&l.inverse);
 return l.rotation?PlaneAngle(vec(l.pivot),vec(l.normal[a]),vec(l.u[a]),vec(l.v[a]),vec(n),vec(f),result)
                  :AxisParameter(vec(l.pivot),vec(axisVector(a)),vec(n),vec(f),result);
}
inline bool CanShow(CSceneMap& scene,CMapManagerAccessor& map){
 return enabled&&map.IsMapReady()&&scene.ModernObjectMode()&&
   !scene.PlaytestActive()&&!scene.PlaytestPreparing()&&!scene.GetCursorRenererPointer()->GetCurrentCRC();
}
inline bool Begin(CSceneMap& scene,CMapManagerAccessor& map,const D3DXMATRIX& vp,const CRect& client,CPoint mouse){
 if(!CanShow(scene,map))return false;
 AmphyObjectTransform::Selection selected;
 Layout l;
 if(!AmphyObjectTransform::Capture(map,selected)||!MakeLayout(selected,vp,client,l))return false;
 if(std::hypot(double(mouse.x-l.center.x),double(mouse.y-l.center.y))<14)return false;
 int axis=-1;double best=64;
 for(int a=0;a<3;++a){
  if(l.rotation){
   for(int j=1;j<RingSamples;++j)if(l.ringVisible[a][j]&&l.ringVisible[a][j-1]){
    const auto& p=l.ring[a][j-1];const auto& q=l.ring[a][j];
    const double d=SegmentDistance2(mouse.x,mouse.y,p.x,p.y,q.x,q.y);
    if(d<best){best=d;axis=a;}
   }
  }else if(l.visible[a]){
   const double d=SegmentDistance2(mouse.x,mouse.y,l.center.x,l.center.y,l.tips[a].x,l.tips[a].y);
   if(d<best){best=d;axis=a;}
  }
 }
 if(axis<0)return false;
 double t=0;
 if(!RayParameter(l,axis,mouse,t)){
  status="Axis too close to the camera direction. Rotate the camera.";
  return true; // do not select an object behind the handle
 }
 drag=Drag{};drag.scene=&scene;drag.map=&map;drag.generation=map.GetCollisionOverlayGeneration();
 drag.selection=std::move(selected);drag.layout=l;drag.axis=axis;drag.start=drag.lastAngle=t;
 const float step=l.rotation?gridDegrees:gridCm;
 drag.grid=snapping&&std::isfinite(step)?(std::max)(1.f,(std::min)(l.rotation?90.f:10000.f,step)):0;
 status=l.rotation?"Drag ring, release to apply. Escape cancels.":"Drag axis, release to apply. Escape cancels.";
 AmphyEditorDiag::Log("GIZMO","Begin mode=%s axis=%d count=%zu",l.rotation?"rotate":"move",axis,drag.selection.size());
 return true;
}
inline bool Active(const CSceneMap& scene){return drag.scene==&scene&&drag.axis>=0;}
inline bool Update(CSceneMap& scene,CPoint mouse){
 if(!Active(scene))return false;
 double t=0;
 if(RayParameter(drag.layout,drag.axis,mouse,t)){
  if(drag.layout.rotation){
   drag.angleAccum+=AngleDelta(t,drag.lastAngle);drag.lastAngle=t;
   const double d=std::round(Snap(drag.angleAccum*180/Pi,drag.grid));
   if(std::isfinite(d))drag.delta=std::remainder(d,360.);
  }else{
   const double d=Snap(t-drag.start,drag.grid);
   if(std::isfinite(d)&&std::abs(d)<=100000.)drag.delta=d;
  }
 }
 return true;
}
inline bool CameraMatches(const CSceneMap& scene,const D3DXMATRIX& vp,const CRect& client){
 if(!Active(scene))return true;
 const auto& l=drag.layout;
 if(client.Width()!=l.client.Width()||client.Height()!=l.client.Height())return false;
 for(int row=0;row<4;++row)for(int col=0;col<4;++col){
  const float a=vp.m[row][col],b=l.vp.m[row][col];
  if(!std::isfinite(a)||std::abs(a-b)>1e-5f*(std::max)(1.f,std::abs(b)))return false;
 }
 return true;
}
inline bool Finish(CSceneMap& scene,CMapManagerAccessor* map,bool apply){
 if(!Active(scene))return false;
 Drag d=std::move(drag);drag=Drag{};
 if(!apply){status="Gizmo cancelled";return true;}
 if(!map||map!=d.map||!CanShow(scene,*map)||map->GetCollisionOverlayGeneration()!=d.generation){
  status="Map changed; gizmo cancelled";return true;
 }
 AmphyObjectTransform::Selection actual;
 if(!AmphyObjectTransform::Capture(*map,actual)||actual!=d.selection){
  status="Selection changed; gizmo cancelled";return true;
 }
 if(std::abs(d.delta)<.01){status="No change";return true;}
 if(d.layout.rotation){
  if(actual.size()!=1){status="Rotation requires one selected object";return true;}
  const float angle=float(d.delta);
  map->BackupObject();
  map->AddSelectedObjectRotation(d.axis==1?angle:0.f,d.axis==0?angle:0.f,d.axis==2?angle:0.f);
  map->BackupObjectCurrent();
  status="Rotation applied. Reprepare Jolt scene.";
  AmphyEditorDiag::Log("GIZMO","Commit rotate channel=%d degrees=%.1f",d.axis,d.delta);
  return true;
 }
 const auto delta=axisVector(d.axis)*float(d.delta);
 // AreaData is stored per sector. Until rehoming has its own transaction,
 // never move a gizmo selection into another sector or beyond map bounds.
 if(d.axis!=2)for(const auto& item:actual){
  WORD x=0,y=0;item.area->GetCoordinate(&x,&y);
  constexpr double sector=25600.;
  const double px=item.transform[0]+delta.x,py=-(item.transform[1]+delta.y);
  if(px<x*sector||px>=(x+1)*sector||py<y*sector||py>=(y+1)*sector){
   status="Move crosses a sector boundary; not applied";
   AmphyEditorDiag::Log("GIZMO","Rejected cross-sector move");
   return true;
  }
 }
 map->BackupObject();
 if(d.axis==2)map->MoveSelectedObjectHeight(delta.z);
 else map->MoveSelectedObject(delta.x,delta.y);
 map->BackupObjectCurrent();
 status="Move applied. Reprepare Jolt scene.";
 AmphyEditorDiag::Log("GIZMO","Commit axis=%d cm=%.2f",d.axis,d.delta);
 return true;
}
inline bool GetLayout(CSceneMap& scene,CMapManagerAccessor& map,const D3DXMATRIX& vp,const CRect& client,
                      Layout& l,int& active,float& amount,CPoint& preview,bool& previewValid){
 active=-1;amount=0;previewValid=false;
 if(!CanShow(scene,map))return false;
 if(Active(scene)){
  l=drag.layout;active=drag.axis;amount=float(drag.delta);
  if(l.rotation){
   const double a=drag.start+amount*Pi/180;
   previewValid=Project(l.pivot+(l.u[active]*float(std::cos(a))+l.v[active]*float(std::sin(a)))*l.radius,l,preview,true);
  }else previewValid=Project(l.pivot+axisVector(active)*amount,l,preview,true);
  return true;
 }
 AmphyObjectTransform::Selection selected;
 return AmphyObjectTransform::Capture(map,selected)&&MakeLayout(selected,vp,client,l);
}
}
