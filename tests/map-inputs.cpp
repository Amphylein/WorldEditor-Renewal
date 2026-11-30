// Portable parser acceptance test; no dependency on game SDK.
#include "../native/MapInputs.h"
#include <cassert>
#include <sstream>
int main(){
 using namespace AmphyEditor;
 const std::string hash(64,'a'), scene(64,'b');
 const auto names=InputNames(2,1);
 assert(names.size()==8&&names[2]=="000000/height.raw"&&names[7]=="001000/AreaData.txt");
 std::string valid="AMPHYINPUTS 1 map 2 1 "+scene+"\n";
 for(const auto& name:names)valid+=hash+" "+name+"\n";
 MapInputs out;
 const auto read=[&](const std::string& s){std::istringstream input(s);return ReadMapInputs(input,out);};
 assert(read(valid)&&out.files.size()==8&&out.sceneHash==scene);
 assert(!read(valid+"extra"));
 assert(!read(valid.substr(0,valid.find("001000/AreaData.txt"))));
 auto bad=valid;bad.replace(bad.find("000000/height.raw"),17,"../unsafe");
 assert(!read(bad));assert(out.files.size()==8);
 assert(!read("AMPHYINPUTS 1 map 65 1 "+scene+"\n"));
 assert(!read("AMPHYINPUTS 1 ../map 1 1 "+scene+"\n"));
 assert(!read("AMPHYINPUTS 2 map 1 1 "+scene+"\n"));
}
