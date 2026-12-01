// GPL-3.0. Source reconstruction, not Windows GUI acceptance.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const files=require('./install-imgui-map-files'),display=require('./install-imgui-map-display'),terrain=require('./install-imgui-terrain');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'latin1');
const assetFixture=[
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "        button(\"Toggle legacy panels\",LegacyPanel);",
    "new": "        button(\"Toggle legacy panels\",LegacyPanel);\n        ImGui::SeparatorText(\"Planned modules\");\n        ImGui::BeginDisabled();\n        ImGui::Button(\"Quest areas / 3D zones\",ImVec2(-1,0));\n        ImGui::Button(\"Exploration & achievements\",ImVec2(-1,0));\n        ImGui::Button(\"Vegetation painter\",ImVec2(-1,0));\n        ImGui::Button(\"MCP / AI tools\",ImVec2(-1,0));\n        ImGui::EndDisabled();\n        ImGui::TextDisabled(\"Not implemented yet\");"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;",
    "new": "        case PaintTexture: {\n            const unsigned long index=static_cast<unsigned long>(value)&255u;\n            auto* textures=CTerrain::GetTextureSet();\n            if(!textures||index<1||index>=textures->GetTextureCount())break;\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(true);map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            std::vector<BYTE> chosen{static_cast<BYTE>(index)};\n            map->SetTextureBrushVector(chosen);map->SetEraseTexture((value&256)!=0);map->SetDrawOnlyOnBlankTile(false);\n            hideMapPage();break;\n        }\n        case PaintWater: {\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_ERASERWATER,value?BST_CHECKED:BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(true);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetEraseWater(value!=0);hideMapPage();break;\n        }\n        case WaterHeight:if(value>=0&&value<=65536)map->SetBrushWaterHeight(static_cast<long>(value));break;\n        case PaintAttributes: {\n            const BYTE flag=static_cast<BYTE>(value&255);\n            if(!flag||(map->IsAbsoluteObjectZ()&&(flag&8)))break;\n            showMapPage(IDC_MAP_TAB_ATTRIBUTE);\n            map->EditingEnd();doc->SetEditingMapAttribute(true);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_ATTRIBUTE);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetAttrEditing(true);map->SetEraseAttr((value&256)!=0);map->SetSelectedAttrFlag(flag);\n            hideMapPage();break;\n        }\n        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);doc->SetEditingMapAttribute(false);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            ImGui::TextWrapped(\"Textures, water and attributes remain available in the existing terrain panel.\");\n            button(\"Open terrain panel\",Terrain);",
    "new": "            ImGui::SeparatorText(\"Texture brush\");\n            auto* textures=CTerrain::GetTextureSet();\n            static int textureIndex=1;\n            const int count=textures?static_cast<int>((std::min)(textures->GetTextureCount(),256ul)):0;\n            if(count>1){\n                textureIndex=(std::max)(1,(std::min)(count-1,textureIndex));\n                if(ImGui::BeginCombo(\"Texture\",textures->GetTexture(textureIndex).stFilename.c_str())){\n                    for(int i=1;i<count;++i){ImGui::PushID(i);\n                        if(ImGui::Selectable(textures->GetTexture(i).stFilename.c_str(),i==textureIndex))textureIndex=i;\n                        ImGui::PopID();}\n                    ImGui::EndCombo();\n                }\n                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex);\n                ImGui::SameLine();if(ImGui::Button(\"Erase texture\"))post(PaintTexture,textureIndex|256);\n            }else ImGui::TextDisabled(\"No terrain textures\");\n            ImGui::SeparatorText(\"Water brush\");\n            float water=(map->GetBrushWaterHeight()*.5f-16384.0f)*.01f;\n            if(ImGui::DragFloat(\"Height (m)\",&water,.05f,-163.84f,163.84f,\"%.2f\",ImGuiSliderFlags_AlwaysClamp))\n                post(WaterHeight,static_cast<LPARAM>(std::lround((water*100.0f+16384.0f)*2.0f)));\n            if(ImGui::Button(\"Paint water\"))post(PaintWater,0);\n            ImGui::SameLine();if(ImGui::Button(\"Erase water\"))post(PaintWater,1);\n            ImGui::SeparatorText(\"Painted attributes\");\n            static bool block=true,waterFlag=false,pvp=false;\n            static int eventId=0;\n            ImGui::Checkbox(\"Block\",&block);ImGui::SameLine();ImGui::Checkbox(\"Water\",&waterFlag);ImGui::SameLine();ImGui::Checkbox(\"No PvP\",&pvp);\n            ImGui::SliderInt(\"Event ID\",&eventId,0,15);\n            const int flags=(block?1:0)|(waterFlag?2:0)|(pvp?4:0)|(eventId<<4);\n            ImGui::BeginDisabled(flags==0);\n            if(ImGui::Button(\"Paint attributes\"))post(PaintAttributes,flags);\n            ImGui::SameLine();if(ImGui::Button(\"Erase attributes\"))post(PaintAttributes,flags|256);\n            ImGui::EndDisabled();\n            ImGui::TextWrapped(\"Attributes are 2D gameplay flags, not 3D geometry. Keep bridge footprints unblocked if walking below is intended.\");\n            button(\"Advanced terrain settings\",Terrain);\n            button(\"Advanced attributes / spawns\",Attributes);"
  }
];
function sources(){
    const s={
        'MainFrm.cpp':read('ClientSource/WorldEditor/MainFrm.cpp')+'\n'+read('ui/FrameHooks.inc'),
        'ModernUI/ModernUI.cpp':read('ui/ModernUI.cpp'),
        'ModernUI/ModernUI.h':read('ui/ModernUI.h'),
        'Scene/SceneMap.h':read('ClientSource/WorldEditor/Scene/SceneMap.h'),
        'DataCtrl/MapManagerAccessor.h':read('ClientSource/WorldEditor/DataCtrl/MapManagerAccessor.h')
    };
    for(const e of assetFixture)s[e.path]=files.patchText(s[e.path],e);
    return s;
}
for(const style of ['LF','CRLF','mixed'])test('direct brush command anchors and idempotence '+style,()=>{
    const input=Object.fromEntries(Object.entries(sources()).map(([k,v])=>[k,v.replace(/\r?\n/g,(_,i)=>style==='CRLF'||style==='mixed'&&i%2===0?'\r\n':'\n')]));
    const out=terrain.patchFiles(display.patchFiles(files.patchFiles(input)));
    assert.deepEqual(terrain.patchFiles(out),out);
    assert.deepEqual(display.patchFiles(files.patchFiles(out)),out);
    const frame=out['MainFrm.cpp'];
    const brush=frame.slice(frame.indexOf('        case BrushSize:'),frame.indexOf('        case ChooseAsset:'));
    assert.doesNotMatch(brush,/showMapPage\(/);
    assert.match(frame,/if\(AmphyUI::Enabled\(\)&&AmphyUI::Ready\(\)&&!m_wndMapCtrlBar.IsWindowVisible\(\)\)return;/);
    assert.match(brush,/modernBrushMode\(true,false,false,false\)/);
    assert.match(brush,/map->SetDrawOnlyOnBlankTile\(blankOnly\)/);
    assert.match(out['ModernUI/ModernUI.cpp'],/Only blank tiles/);
    assert.match(out['ModernUI/ModernUI.cpp'],/#include "\.\.\/DataCtrl\/MapAccessorTerrain\.h"/);
});
test('refuse unknown local changes without changing sources',()=>{
    const input=display.patchFiles(files.patchFiles(sources()));
    input['MainFrm.cpp']='local changes';
    const copy={...input};assert.throws(()=>terrain.patchFiles(input),/Missing\/ambiguous/);assert.deepEqual(input,copy);
});
