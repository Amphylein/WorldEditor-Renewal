// GPL-3.0. Portable index/parser and pose tests.
#include "LiveInstanceIndex.h"
#ifdef NDEBUG
#undef NDEBUG
#endif
#include <cassert>
#include <iostream>
#include <limits>
using namespace AmphyEditor;
int main(){
 const std::string scene(64,'a'),hash(64,'b');
 MapInputs inputs;inputs.width=2;inputs.height=1;inputs.sceneHash=scene;
 const std::string head="AMPHYINSTANCES 1 "+scene+" "+hash+" 2 1 ";
 LiveInstanceIndex index;
 auto read=[&](const std::string& data){std::istringstream s(data);return ReadLiveInstanceIndex(s,inputs,hash,index);};
 assert(read(head+"3\n3 123 3 1\n4 123 3 2\n5 456 4 2\n"));
 assert(index.rows.size()==3&&index.rows[1].id==4);
 assert(!read(head+"2\n3 123 3 1\n3 123 3 2\n"));
 assert(!read(head+"2\n3 123 3 1\n4 456 3 2\n"));
 assert(!read(head+"2\n3 123 3 1\n4 123 4 2\n"));
 assert(!read(head+"1\n3 123 2 1\n"));
 assert(!read(head+"1\n3 123 3 3\n"));
 assert(!read(head+"1\n3 123 3 1\nextra"));
 assert(!read(head+"100001\n"));
 assert(!read(head+"1\n3 -1 3 1\n"));
 assert(!read(head+"1\n3 4294967296 3 1\n"));
 assert(!read("AMPHYINSTANCES 1 "+scene+" "+std::string(64,'c')+" 2 1 0\n"));
 assert(index.rows.size()==3);
 const std::string v2="AMPHYINSTANCES 2 "+scene+" "+hash+" 2 1 ";
 assert(read(v2+"2\n3 123 3 1 scale32=3f000000\n4 123 3 2 scale32=3fc00000\n"));
 assert(index.version==2&&index.rows[0].scale==.5f&&index.rows[1].scale==1.5f);
 assert(!read(v2+"1\n3 123 3 1\n"));
 assert(!read(v2+"1\n3 123 3 1 scale32=7fc00000\n"));
 assert(!read(head+"1\n3 123 3 1 scale32=3f800000\n"));
 const float pose[]={500,1000,-12345,0,0,0,1};
 const float reflected[]={500,1000,-12345,0,0,0,-1};
 const float close[]={500.125f,1000,-12345,0,0,0,1};
 const float far[]={500.5f,1000,-12345,0,0,0,1};
 const float rotated[]={500,1000,-12345,0,0,.008726535f,.999961923f};
 const float nan[]={500,1000,std::numeric_limits<float>::quiet_NaN(),0,0,0,1};
 assert(SameLivePose(pose,reflected)&&SameLivePose(pose,close));
 assert(!SameLivePose(pose,far)&&!SameLivePose(pose,rotated)&&!SameLivePose(pose,nan));
 assert(LiveCell(25599,100,2,1)==1&&LiveCell(25600,100,2,1)==2);
 assert(LiveCell(51200,100,2,1)==0&&LiveCell(-1,100,2,1)==0&&LiveCell(100,25600,2,1)==0);
 std::cout<<"Live index, pose, quaternion sign, invalid input and sector tests passed\n";
}
