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
 if(t<0)t=0;if(t>1)t=1;
 const double dx=px-x0-t*x,dy=py-y0-t*y;
 return dx*dx+dy*dy;
}
inline double Snap(double amount,double grid){
 return grid>0&&std::isfinite(grid)?std::round(amount/grid)*grid:amount;
}
}
