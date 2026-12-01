// GPL-3.0. Catalogue source-contract test. No proprietary source fixture.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const files=require('./install-imgui-map-files'),assets=require('./install-imgui-assets');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'latin1');
// Small synthetic registry shape; the installer also checks the actual private checkout.
const registryFixture="class CPropertyManager {\npublic:\n\tprotected:\n    Registry m_PropertyByCRCMap;\n};\n";
const objectFixture="        case Properties:\n        case ChooseAsset:{\n            if(!scene||scene->PlaytestPreparing())break;\n            scene->ModernCancelObjectGesture();\n            doc->SetActiveMode(ID_VIEW_MAP);\n            doc->SetEditingMapAttribute(false);\n            map->EditingEnd();map->SetHeightEditing(false);map->SetTextureEditing(false);\n            map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_OBJECT);\n            map->CancelSelect();\n            // Synchronize legacy tab state for wheel/key commands which still\n            // call UpdateMapControlBar; never show the hidden panel.\n            const UINT objectTabIds[5]={IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE};\n            for(int tabIndex=0;tabIndex<5;++tabIndex){\n                const UINT tabId=objectTabIds[tabIndex];\n                m_wndMapCtrlBar.m_pageTab.CheckDlgButton(tabId,tabId==IDC_MAP_TAB_OBJECT?BST_CHECKED:BST_UNCHECKED);\n            }\n            const DWORD crc=command==Properties?0:static_cast<DWORD>(value);\n            scene->ChangeCursor(crc);\n            hideMapPage();\n            AmphyEditorDiag::Log(\"INPUT\",\"Object mode armed crc=%lu\",static_cast<unsigned long>(crc));\n            break;\n        }";
const selectFixture={"path":"ModernUI/ModernUI.cpp","old":"            ImGui::BeginDisabled(!ready);\n            if(ImGui::Selectable(a.name.c_str()))post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            ImGui::EndDisabled();ImGui::PopID();","new":"            if(ImGui::Selectable(a.name.c_str(),AssetPreview::Selected()==a.crc)){\n                AssetPreview::Select(a.crc,a.name);\n                if(ready&&!scene->PlaytestPreparing())post(ChooseAsset,static_cast<LPARAM>(a.crc));\n            }\n            ImGui::PopID();"};
function sources(){
    return {
        '../GameLib/PropertyManager.h':registryFixture,
        'MainFrm.cpp':'#include "DataCtrl/MapAccessorTerrain.h"\n'+read('ui/FrameHooks.inc').replace(
            '        case ChooseAsset:showMapPage(IDC_MAP_TAB_OBJECT);scene->ChangeCursor(static_cast<DWORD>(value));hideMapPage();break;',objectFixture),
        'ModernUI/ModernUI.cpp':files.patchText(read('ui/ModernUI.cpp'),selectFixture)
    };
}
for(const style of ['LF','CRLF','mixed'])test('asset registry catalogue and idempotence '+style,()=>{
    const input=Object.fromEntries(Object.entries(sources()).map(([k,v])=>[k,v.replace(/\r?\n/g,(_,i)=>style==='CRLF'||style==='mixed'&&i%2===0?'\r\n':'\n')]));
    const out=assets.patchFiles(input);
    assert.deepEqual(assets.patchFiles(out),out);
    const frame=out['MainFrm.cpp'];
    const collect=frame.slice(frame.indexOf('void CMainFrame::ModernCollectAssets'),frame.indexOf('void CMainFrame::ModernExecute'));
    assert.doesNotMatch(collect,/CTreeCtrl|HTREEITEM|GetDlgItem/);
    assert.match(collect,/VisitEditorProperties/);
    assert.match(collect,/property->GetFileName\(\)/);
    assert.match(collect,/result.size\(\)<100000/);
    assert.match(frame,/Property is no longer registered/);
    assert.match(out['../GameLib/PropertyManager.h'],/static_cast<const CProperty\*>\(item.second\)/);
    assert.match(out['ModernUI/ModernUI.cpp'],/Search property path or CRC/);
});
test('refuse missing registry anchor without mutating caller data',()=>{
    const input=sources();input['../GameLib/PropertyManager.h']='unknown registry';
    const copy={...input};assert.throws(()=>assets.patchFiles(input),/Missing\/ambiguous/);assert.deepEqual(input,copy);
});
