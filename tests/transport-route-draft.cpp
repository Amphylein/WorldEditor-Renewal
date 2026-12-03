// GPL-3.0. Portable authoring validation and timeline tests.
#include "../ui/TransportRouteDraft.h"
#include "../ui/TransportRouteHeading.h"
#include "../native/EditorRouteContact.h"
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
  d.modelResource="d:/ymir work/zeppelin.gr2";d.visualOffsetCm={1,2,-300};
  d.visualYaw=90;d.visualScale=1.5f;d.clips={0,1,2,3,4};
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
  malformed=json;const auto version=malformed.find("\"schemaVersion\": 2");
  check(version!=std::string::npos,"missing version");malformed[version+17]='9';
  check(!ReadJson(malformed,d.map,loaded,error),"unknown schema accepted");
  check(loaded.modelResource==d.modelResource&&loaded.clips==d.clips&&
        loaded.visualOffsetCm==d.visualOffsetCm&&near(loaded.visualYaw,90)&&near(loaded.visualScale,1.5),"visual round-trip");
  auto legacy=json;const auto begin=legacy.find("  \"modelResource\""),end=legacy.find("  \"units\"");
  check(begin!=std::string::npos&&end>begin,"legacy fixture fields");
  legacy.erase(begin,end-begin);legacy[legacy.find("\"schemaVersion\": 2")+17]='1';
  Draft old;check(ReadJson(legacy,d.map,old,error)&&old.modelResource.empty()&&old.clips[0]==-1,"v1 migration");
  const auto duration=[](int){return .5;};
  check(SelectClip(d,PreviewPhase(d,1),duration).clip==IdleClip,"idle");
  check(SelectClip(d,PreviewPhase(d,2.1),duration).clip==TakeoffClip,"departure");
  check(SelectClip(d,PreviewPhase(d,3.5),duration).clip==FlightClip,"cruise");
  check(SelectClip(d,PreviewPhase(d,4.8),duration).clip==LandingClip,"approach");
  check(SelectClip(d,PreviewPhase(d,5.1),duration).clip==StopClip,"arrival");
  check(SelectClip(d,PreviewPhase(d,5.8),duration).clip==IdleClip,"idle after arrival");
  check(SelectClip(d,PreviewPhase(d,3.5),duration).seconds<.5,"loop phase");
  check(!ValidModelResource("../bad.gr2")&&!ValidModelResource("http://x.gr2"),"unsafe model path");
  struct V{float x,y,z;};
  using AmphyEditor::RouteContact::IntersectsSweptDeck;
  const V from{0,0,100},to{20,0,100},half{200,200,20};
  check(IntersectsSweptDeck(V{250,0,100},40,35,from,to,half,1),"side contact not guarded");
  check(!IntersectsSweptDeck(V{400,0,100},40,35,from,to,half,1),"false distant contact");
  check(!IntersectsSweptDeck(V{250,0,400},40,35,from,to,half,1),"false elevated contact");
  Draft turns=d;
  turns.stops={{{100,100,100},2,true},{{400,100,100},1,true},{{400,400,100},1,true}};
  check(near(RouteYaw(turns,0,true,false),0),"east heading");
  check(near(RouteYaw(turns,1,true,false),-90),"map Y to render heading");
  check(near(RouteYaw(turns,1,false,true),0),"retain incoming heading during dwell");
  check(near(PreviewYaw(turns,3),0)&&near(PreviewYaw(turns,6.5),-90),"preview heading");
  turns.loop=false;turns.stops.push_back({{400,400,200},1,true});
  check(near(RouteYaw(turns,2,true,false),-90),"vertical leg preserves prior heading");
  check(near(RouteYaw(turns,3,false,true),-90),"terminal hold preserves heading");
  check(near(PreviewYaw(turns,100),-90),"finished route heading");
  d.loop=false;check(near(Duration(d),6)&&near(Sample(d,40)[0],400),"terminal hold");
  d.stops[1].xyz=d.stops[0].xyz;check(!Validate(d,error),"duplicate accepted");
  d.stops[1].xyz={400,100,100};d.stops[0].dwell=0;check(!Validate(d,error),"boarding without stop");
  d.stops[0].dwell=2;d.speed=std::numeric_limits<float>::quiet_NaN();check(!Validate(d,error),"NaN accepted");
  d.speed=100;d.map="../bad";check(!Validate(d,error),"unsafe map name");
  d.map="transport_test";d.halfExtentsCm[0]=0;check(!Validate(d,error),"invalid extents");
  std::cout<<"Transport draft validation and timeline: PASS\n";return 0;
 }catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
}
