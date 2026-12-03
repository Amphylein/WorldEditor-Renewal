// GPL-3.0. Portable authoring validation and timeline tests.
#include "../ui/TransportRouteDraft.h"
#include <iostream>
#include <limits>
#include <stdexcept>
using namespace AmphyEditor::TransportDraft;
static void check(bool result,const char* message){if(!result)throw std::runtime_error(message);}
static bool near(double a,double b){return std::abs(a-b)<.0001;}
int main(){
 try{
  Draft d;d.map="transport_test";d.mapIndex=9001;d.id=12;d.speed=100;d.loop=true;
  d.stops={{{100,100,100},2,true},{{400,100,100},1,true}};
  std::string error,json;
  check(Validate(d,error),"valid route rejected");
  check(near(Travel(d,1),3)&&near(Travel(d,0),3)&&near(Duration(d),9),"loop duration");
  check(near(Sample(d,1)[0],100),"initial dwell");
  check(near(Sample(d,3.5)[0],250),"mid-leg");
  check(near(Sample(d,5.5)[0],400),"terminal dwell");
  check(near(Sample(d,7.5)[0],250),"return leg");
  check(near(Sample(d,9)[0],100),"loop wrap");
  check(Json(d,json,error)&&json.find("\"draftOnly\": true")!=std::string::npos,"draft export");
  check(json.find("\"halfExtentsCm\": [200, 200, 20]")!=std::string::npos,"deck size");
  Draft loaded;check(ReadJson(json,d.map,loaded,error),"round-trip JSON rejected");
  std::string roundtrip;check(Json(loaded,roundtrip,error)&&roundtrip==json,"round-trip differs");
  check(!ReadJson(json,"different_map",loaded,error)&&loaded.map==d.map,"wrong map or mutated previous");
  auto malformed=json;const auto where=malformed.find("\"travelSeconds\": 3");
  check(where!=std::string::npos,"missing travel key");malformed[where+17]='9';
  check(!ReadJson(malformed,d.map,loaded,error),"tampered duration accepted");
  check(!ReadJson(json+"{}",d.map,loaded,error),"trailing document accepted");
  check(!ReadJson(json.substr(0,json.size()-5),d.map,loaded,error),"truncated draft accepted");
  malformed=json;const auto version=malformed.find("\"schemaVersion\": 1");
  check(version!=std::string::npos,"missing version");malformed[version+17]='2';
  check(!ReadJson(malformed,d.map,loaded,error),"unknown schema accepted");
  d.loop=false;check(near(Duration(d),6)&&near(Sample(d,40)[0],400),"terminal hold");
  d.stops[1].xyz=d.stops[0].xyz;check(!Validate(d,error),"duplicate accepted");
  d.stops[1].xyz={400,100,100};d.stops[0].dwell=0;check(!Validate(d,error),"boarding without stop");
  d.stops[0].dwell=2;d.speed=std::numeric_limits<float>::quiet_NaN();check(!Validate(d,error),"NaN accepted");
  d.speed=100;d.map="../bad";check(!Validate(d,error),"unsafe map name");
  d.map="transport_test";d.halfExtentsCm[0]=0;check(!Validate(d,error),"invalid extents");
  std::cout<<"Transport draft validation and timeline: PASS\n";return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
