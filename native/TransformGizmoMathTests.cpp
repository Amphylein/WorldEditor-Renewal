// GPL-3.0. No Windows, Direct3D or Granny dependencies.
#include "TransformGizmoMath.h"
#ifdef NDEBUG
#undef NDEBUG
#endif
#include <cassert>
#include <iostream>
#include <limits>
using namespace AmphyGizmoMath;
int main(){
 double t=0;
 assert(AxisParameter({0,0,0},{1,0,0},{15,0,-10},{15,0,10},t)&&std::abs(t-15)<1e-8);
 assert(AxisParameter({0,0,0},{0,0,1},{0,-10,-80},{0,10,-80},t)&&std::abs(t+80)<1e-8);
 assert(AxisParameter({100,200,300},{0,1,0},{100,220,290},{100,240,310},t)&&std::abs(t-30)<1e-8);
 assert(!AxisParameter({0,0,0},{1,0,0},{0,1,0},{100,1,0},t));
 assert(!AxisParameter({0,0,0},{1,0,0},{0,1,0},{100,1.001,0},t));
 assert(!AxisParameter({0,0,0},{1,0,0},{10,0,10},{10,0,20},t));
 assert(!AxisParameter({0,0,0},{1,0,0},{10,0,10},{10,0,10},t));
 assert(!AxisParameter({0,0,0},{1,0,0},{10,0,10},{10,0,std::numeric_limits<double>::infinity()},t));
 assert(std::abs(SegmentDistance2(5,3,0,0,10,0)-9)<1e-8);
 assert(std::abs(SegmentDistance2(15,0,0,0,10,0)-25)<1e-8);
 assert(SegmentDistance2(1,1,0,0,0,0)>1e20);
 assert(Snap(-8051,100)==-8100&&Snap(8051,100)==8100&&Snap(12.5,0)==12.5);
 constexpr double pi=3.14159265358979323846;
 const Vec origin{0,0,0},normal{0,0,1},u{1,0,0},v{0,1,0};
 assert(PlaneAngle(origin,normal,u,v,{10,0,-10},{10,0,10},t)&&std::abs(t)<1e-8);
 assert(PlaneAngle(origin,normal,u,v,{0,10,-10},{0,10,10},t)&&std::abs(t-pi/2)<1e-8);
 assert(PlaneAngle(origin,normal,u,v,{0,-10,-10},{0,-10,10},t)&&std::abs(t+pi/2)<1e-8);
 assert(!PlaneAngle(origin,normal,u,v,{0,0,-10},{0,0,10},t));
 assert(!PlaneAngle(origin,normal,u,v,{0,1,10},{10,1,10},t));
 assert(!PlaneAngle(origin,normal,u,v,{0,1,10},{0,1,20},t));
 assert(std::abs(AngleDelta(-179*pi/180,179*pi/180)-2*pi/180)<1e-8);
 assert(std::abs(AngleDelta(179*pi/180,-179*pi/180)+2*pi/180)<1e-8);
 std::cout<<"Axis projection, negative height, ring angle, degeneracy and snap tests passed\n";
}
