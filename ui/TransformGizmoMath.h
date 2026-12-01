// GPL-3.0. Standalone math for the projected-axis editor gizmo.
#pragma once
#include <cmath>
namespace AmphyGizmoMath {
struct Vec { double x=0,y=0,z=0; };
inline Vec sub(Vec a,Vec b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
inline double dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
// Closest point on an infinite unit axis to the camera ray. Reject nearly
// parallel views, behind-camera results and non-finite math.
inline bool AxisParameter(Vec pivot,Vec axis,Vec nearPoint,Vec farPoint,double& value){
 const Vec d=sub(farPoint,nearPoint), w=sub(nearPoint,pivot);
 const double dd=dot(d,d),aa=dot(axis,axis),ad=dot(axis,d);
 const double den=aa*dd-ad*ad;
 if(!std::isfinite(den)||dd<=0||aa<=0||den<=aa*dd*1e-4)return false;
 const double dw=dot(d,w),aw=dot(axis,w);
 const double rayT=(ad*aw-aa*dw)/den;
 const double axisT=(dd*aw-ad*dw)/den;
 if(!std::isfinite(rayT)||!std::isfinite(axisT)||rayT<0)return false;
 value=axisT;return true;
}
inline double SegmentDistance2(double px,double py,double x0,double y0,double x1,double y1){
 const double x=x1-x0,y=y1-y0,den=x*x+y*y;
 if(den<1e-8)return 1e30;
 double t=((px-x0)*x+(py-y0)*y)/den;
 if(t<0)t=0;
 if(t>1)t=1;
 const double dx=px-x0-t*x,dy=py-y0-t*y;
 return dx*dx+dy*dy;
}
inline Vec add(Vec a,Vec b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
inline Vec scale(Vec a,double k){return {a.x*k,a.y*k,a.z*k};}
inline Vec cross(Vec a,Vec b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
// Ring parameter in the oriented plane. Reject an edge-on plane or a
// ray passing through the rotation centre where angle is indeterminate.
inline bool PlaneAngle(Vec pivot,Vec normal,Vec u,Vec v,Vec nearPoint,Vec farPoint,double& angle){
 const Vec ray=sub(farPoint,nearPoint);
 const double dd=dot(ray,ray),nn=dot(normal,normal),den=dot(normal,ray);
 if(!std::isfinite(dd)||!std::isfinite(nn)||dd<=0||nn<=0||den*den<=dd*nn*1e-4)return false;
 const double t=dot(normal,sub(pivot,nearPoint))/den;
 if(!std::isfinite(t)||t<0)return false;
 const Vec radial=sub(add(nearPoint,scale(ray,t)),pivot);
 const double x=dot(radial,u),y=dot(radial,v);
 if(!std::isfinite(x)||!std::isfinite(y)||x*x+y*y<1e-8)return false;
 angle=std::atan2(y,x);return true;
}
inline double AngleDelta(double current,double previous){
 return std::remainder(current-previous,6.2831853071795864769);
}
inline double Snap(double amount,double grid){
 return grid>0&&std::isfinite(grid)?std::round(amount/grid)*grid:amount;
}
}
