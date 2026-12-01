// GPL-3.0. W9 direct map brush commands after ImGui map display.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {patchText}=require('./install-imgui-map-files');
const edits=[
  {
    "path": "MainFrm.cpp",
    "old": "\tint iMode = m_wndMapCtrlBar.UpdatePage();",
    "new": "    // Hidden legacy controls are not authoritative in the modern workspace.\n    if(AmphyUI::Enabled()&&AmphyUI::Ready()&&!m_wndMapCtrlBar.IsWindowVisible())return;\n\tint iMode = m_wndMapCtrlBar.UpdatePage();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "    auto showMapPage=[&](UINT id) {",
    "new": "    // Modern editing mode is set on the engine, never via a visible MFC page.\n    // The tab checks only keep the explicit legacy fallback navigable.\n    auto modernMapPage=[&](UINT tab,int mode) {\n        if(!scene||scene->PlaytestPreparing())return false;\n        doc->SetActiveMode(ID_VIEW_MAP);\n        if(ready){\n            scene->ModernCancelObjectGesture();\n            map->EditingEnd();\n            map->SetHeightEditing(false);map->SetTextureEditing(false);\n            map->SetWaterEditing(false);map->SetAttrEditing(false);\n            map->SetMonsterAreaInfoEditing(false);\n        }\n        doc->SetEditingMapAttribute(false);doc->SetEditingDirectionalLight(false);\n        scene->SetEditingMode(mode);\n        ShowControlBar(&m_wndMapCtrlBar,FALSE,FALSE);\n        ShowControlBar(&m_wndObjectCtrlBar,FALSE,FALSE);\n        ShowControlBar(&m_wndEffectCtrlBar,FALSE,FALSE);\n        ShowControlBar(&m_wndFlyCtrlBar,FALSE,FALSE);\n        const UINT tabs[]={IDC_MAP_TAB_FILE,IDC_MAP_TAB_TERRAIN,IDC_MAP_TAB_OBJECT,IDC_MAP_TAB_ENVIRONMENT,IDC_MAP_TAB_ATTRIBUTE};\n        for(UINT n:tabs)m_wndMapCtrlBar.m_pageTab.CheckDlgButton(n,n==tab?BST_CHECKED:BST_UNCHECKED);\n        return true;\n    };\n    auto modernBrushMode=[&](bool attributes,bool height,bool texture,bool water) {\n        if(!ready||!modernMapPage(attributes?IDC_MAP_TAB_ATTRIBUTE:IDC_MAP_TAB_TERRAIN,\n            attributes?CSceneMap::EDITING_MODE_ATTRIBUTE:CSceneMap::EDITING_MODE_TERRAIN))return false;\n        const BYTE maxSize=attributes?120:30;\n        map->SetMaxBrushSize(maxSize);\n        map->SetBrushSize(map->GetBrushSize());map->SetBrushSizeY(map->GetBrushSizeY());\n        if(!attributes){map->SetMaxBrushStrength(128);map->SetBrushStrength(map->GetBrushStrength());}\n        doc->SetEditingMapAttribute(attributes);\n        map->SetHeightEditing(height);map->SetTextureEditing(texture);\n        map->SetWaterEditing(water);map->SetAttrEditing(attributes);\n        // Keep only passive mirrors; no WM_COMMAND and no UpdatePage.\n        auto& terrain=m_wndMapCtrlBar.m_pageTerrain;\n        terrain.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,height?BST_CHECKED:BST_UNCHECKED);\n        terrain.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,texture?BST_CHECKED:BST_UNCHECKED);\n        terrain.CheckDlgButton(IDC_CHECK_WATERBRUSH,water?BST_CHECKED:BST_UNCHECKED);\n        auto& attr=m_wndMapCtrlBar.m_pageAttribute;\n        attr.CheckDlgButton(IDC_CHECK_CELLEEDIT,attributes?BST_CHECKED:BST_UNCHECKED);\n        attr.CheckDlgButton(IDC_CHECK_MONSTERAREAINFO_ADD,BST_UNCHECKED);\n        return true;\n    };\n    auto showMapPage=[&](UINT id) {"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case MapMode:showMapPage(IDC_MAP_TAB_FILE);hideMapPage();return;",
    "new": "        case MapMode:modernMapPage(IDC_MAP_TAB_FILE,CSceneMap::EDITING_MODE_NONE);return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "            ShowControlBar(bar,!bar->IsWindowVisible(),FALSE);return;",
    "new": "            const bool opening=!bar->IsWindowVisible();\n            ShowControlBar(bar,opening,FALSE);\n            if(opening&&bar==&m_wndMapCtrlBar)UpdateMapControlBar();\n            return;"
  },
  {
    "path": "MainFrm.cpp",
    "old": "                ShowControlBar(&m_wndFlyCtrlBar,mode==ID_VIEW_FLY,FALSE);",
    "new": "                ShowControlBar(&m_wndFlyCtrlBar,mode==ID_VIEW_FLY,FALSE);\n                if(mode==ID_VIEW_MAP)UpdateMapControlBar();"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case BrushSize:if(value>=0&&value<=255)map->SetBrushSize(static_cast<BYTE>(value));break;\n        case BrushSizeY:if(value>=0&&value<=255)map->SetBrushSizeY(static_cast<BYTE>(value));break;\n        case BrushStrength:if(value>=0&&value<=255)map->SetBrushStrength(static_cast<BYTE>(value));break;\n        case BrushShape:showMapPage(IDC_MAP_TAB_TERRAIN);map->SetBrushShape(value==0?CTerrainAccessor::BRUSH_SHAPE_CIRCLE:CTerrainAccessor::BRUSH_SHAPE_SQUARE);hideMapPage();break;\n        case BrushType:{\n            const DWORD modes[]={CTerrainAccessor::BRUSH_TYPE_UP,CTerrainAccessor::BRUSH_TYPE_DOWN,CTerrainAccessor::BRUSH_TYPE_PLATEAU,CTerrainAccessor::BRUSH_TYPE_NOISE,CTerrainAccessor::BRUSH_TYPE_SMOOTH};\n            if(value>=0&&value<5){\n                showMapPage(IDC_MAP_TAB_TERRAIN);\n                auto& page=m_wndMapCtrlBar.m_pageTerrain;\n                page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_CHECKED);\n                page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_UNCHECKED);\n                page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_UNCHECKED);\n                map->SetHeightEditing(true);map->SetTextureEditing(false);map->SetWaterEditing(false);map->SetAttrEditing(false);\n                map->SetBrushType(modes[value]);hideMapPage();\n            }break;\n        }",
    "new": "        case BrushSize:\n        case BrushSizeY:\n        case BrushStrength:\n            if(!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||value<0||value>255)break;\n            if(command==BrushSize)map->SetBrushSize(static_cast<BYTE>(value));\n            else if(command==BrushSizeY)map->SetBrushSizeY(static_cast<BYTE>(value));\n            else map->SetBrushStrength(static_cast<BYTE>(value));\n            break;\n        case BrushShape:{\n            if(!scene||scene->PlaytestPreparing()||doc->GetActiveMode()!=ID_VIEW_MAP||(value!=0&&value!=1))break;\n            map->SetBrushShape(value==0?CTerrainAccessor::BRUSH_SHAPE_CIRCLE:CTerrainAccessor::BRUSH_SHAPE_SQUARE);\n            auto& terrain=m_wndMapCtrlBar.m_pageTerrain;\n            terrain.CheckRadioButton(IDC_MAP_TERRAIN_BRUSH_SHAPE_CIRCLE,IDC_MAP_TERRAIN_BRUSH_SHAPE_SQUARE,\n                value==0?IDC_MAP_TERRAIN_BRUSH_SHAPE_CIRCLE:IDC_MAP_TERRAIN_BRUSH_SHAPE_SQUARE);\n            auto& attr=m_wndMapCtrlBar.m_pageAttribute;\n            attr.CheckRadioButton(IDC_MAP_ATTR_BRUSH_SHAPE_CIRCLE,IDC_MAP_ATTR_BRUSH_SHAPE_SQUARE,\n                value==0?IDC_MAP_ATTR_BRUSH_SHAPE_CIRCLE:IDC_MAP_ATTR_BRUSH_SHAPE_SQUARE);\n            break;\n        }\n        case BrushType:{\n            const DWORD modes[]={CTerrainAccessor::BRUSH_TYPE_UP,CTerrainAccessor::BRUSH_TYPE_DOWN,CTerrainAccessor::BRUSH_TYPE_PLATEAU,CTerrainAccessor::BRUSH_TYPE_NOISE,CTerrainAccessor::BRUSH_TYPE_SMOOTH};\n            const UINT ids[]={IDC_MAP_TERRAIN_BRUSH_UP,IDC_MAP_TERRAIN_BRUSH_DOWN,IDC_MAP_TERRAIN_BRUSH_PLATEAU,IDC_MAP_TERRAIN_BRUSH_NOISE,IDC_MAP_TERRAIN_BRUSH_SMOOTH};\n            if(value<0||value>=5||!modernBrushMode(false,true,false,false))break;\n            map->SetBrushType(modes[value]);\n            m_wndMapCtrlBar.m_pageTerrain.CheckRadioButton(IDC_MAP_TERRAIN_BRUSH_UP,IDC_MAP_TERRAIN_BRUSH_SMOOTH,ids[value]);\n            break;\n        }"
  },
  {
    "path": "MainFrm.cpp",
    "old": "        case PaintTexture: {\n            const unsigned long index=static_cast<unsigned long>(value)&255u;\n            auto* textures=CTerrain::GetTextureSet();\n            if(!textures||index<1||index>=textures->GetTextureCount())break;\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(true);map->SetWaterEditing(false);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            std::vector<BYTE> chosen{static_cast<BYTE>(index)};\n            map->SetTextureBrushVector(chosen);map->SetEraseTexture((value&256)!=0);map->SetDrawOnlyOnBlankTile(false);\n            hideMapPage();break;\n        }\n        case PaintWater: {\n            showMapPage(IDC_MAP_TAB_TERRAIN);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_HEIGHTBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_TEXTUREBRUSH,BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_WATERBRUSH,BST_CHECKED);\n            page.CheckDlgButton(IDC_CHECK_ERASERWATER,value?BST_CHECKED:BST_UNCHECKED);\n            map->EditingEnd();doc->SetEditingMapAttribute(false);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_TERRAIN);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(true);map->SetAttrEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetEraseWater(value!=0);hideMapPage();break;\n        }\n        case WaterHeight:if(value>=0&&value<=65536)map->SetBrushWaterHeight(static_cast<long>(value));break;\n        case PaintAttributes: {\n            const BYTE flag=static_cast<BYTE>(value&255);\n            if(!flag||(map->IsAbsoluteObjectZ()&&(flag&8)))break;\n            showMapPage(IDC_MAP_TAB_ATTRIBUTE);\n            map->EditingEnd();doc->SetEditingMapAttribute(true);\n            scene->SetEditingMode(CSceneMap::EDITING_MODE_ATTRIBUTE);\n            map->SetHeightEditing(false);map->SetTextureEditing(false);map->SetWaterEditing(false);map->SetMonsterAreaInfoEditing(false);\n            map->SetAttrEditing(true);map->SetEraseAttr((value&256)!=0);map->SetSelectedAttrFlag(flag);\n            hideMapPage();break;\n        }",
    "new": "        case PaintTexture: {\n            if(value<0||value>0x3ff)break;\n            const unsigned long index=static_cast<unsigned long>(value)&255u;\n            auto* textures=CTerrain::GetTextureSet();\n            if(!textures||index<1||index>=textures->GetTextureCount()||!modernBrushMode(false,false,true,false))break;\n            const bool erase=(value&256)!=0,blankOnly=!erase&&(value&512)!=0;\n            std::vector<BYTE> chosen{static_cast<BYTE>(index)};\n            map->SetTextureBrushVector(chosen);map->SetEraseTexture(erase);map->SetDrawOnlyOnBlankTile(blankOnly);\n            auto& page=m_wndMapCtrlBar.m_pageTerrain;\n            page.CheckDlgButton(IDC_CHECK_ERASER,erase?BST_CHECKED:BST_UNCHECKED);\n            page.CheckDlgButton(IDC_CHECK_DRAW_ON_BLANK_TILE_ONLY,blankOnly?BST_CHECKED:BST_UNCHECKED);\n            break;\n        }\n        case PaintWater: {\n            if((value!=0&&value!=1)||!modernBrushMode(false,false,false,true))break;\n            map->SetEraseWater(value!=0);\n            m_wndMapCtrlBar.m_pageTerrain.CheckDlgButton(IDC_CHECK_ERASERWATER,value?BST_CHECKED:BST_UNCHECKED);\n            break;\n        }\n        case WaterHeight:\n            if(scene&&!scene->PlaytestPreparing()&&doc->GetActiveMode()==ID_VIEW_MAP&&value>=0&&value<=65536)\n                map->SetBrushWaterHeight(static_cast<long>(value));\n            break;\n        case PaintAttributes: {\n            if(value<0||value>0x1ff)break;\n            const BYTE flag=static_cast<BYTE>(value&255);\n            if(!flag||(map->IsAbsoluteObjectZ()&&(flag&8))||!modernBrushMode(true,false,false,false))break;\n            map->SetEraseAttr((value&256)!=0);map->SetSelectedAttrFlag(flag);\n            auto& page=m_wndMapCtrlBar.m_pageAttribute;\n            page.CheckDlgButton(IDC_CHECK_ATTRERASER,(value&256)?BST_CHECKED:BST_UNCHECKED);\n            const UINT ids[]={IDC_MAP_ATTR0_CHECKBOX,IDC_MAP_ATTR1_CHECKBOX,IDC_MAP_ATTR2_CHECKBOX,IDC_MAP_ATTR3_CHECKBOX};\n            for(unsigned i=0;i<4;++i)page.CheckDlgButton(ids[i],(flag&(1u<<i))?BST_CHECKED:BST_UNCHECKED);\n            break;\n        }"
  },
  {
    "path": "DataCtrl/MapManagerAccessor.h",
    "old": "\t\tvoid\t\t\t\tSetBrushType (DWORD dwType);",
    "new": "\t\tvoid\t\t\t\tSetBrushType (DWORD dwType);\n        DWORD ModernBrushType() const { return m_dwBrushType; }\n        BYTE ModernBrushSizeLimit() const { return m_byMAXBrushSize; }\n        BYTE ModernBrushStrengthLimit() const { return m_byMAXBrushStrength; }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            int size=map->GetBrushSize(),sizeY=map->GetBrushSizeY(),strength=map->GetBrushStrength();\n            if(ImGui::SliderInt(\"Radius X\",&size,0,255))post(BrushSize,size);\n            if(ImGui::SliderInt(\"Radius Y\",&sizeY,0,255))post(BrushSizeY,sizeY);\n            if(ImGui::SliderInt(\"Strength\",&strength,0,255))post(BrushStrength,strength);\n            if(ImGui::Button(\"Circle\"))post(BrushShape,0);ImGui::SameLine();if(ImGui::Button(\"Square\"))post(BrushShape,1);\n            const char* names[]={\"Raise\",\"Lower\",\"Plateau\",\"Noise\",\"Smooth\"};\n            for(int i=0;i<5;++i)if(ImGui::Button(names[i],ImVec2(-1,0)))post(BrushType,i);",
    "new": "            ImGui::BeginDisabled(!scene||scene->PlaytestPreparing());\n            ImGui::TextDisabled(\"Active brush: %s\",map->isAttrEditing()?\"Attributes\":map->isWaterEditing()?\"Water\":\n                map->isTextureEditing()?\"Texture\":map->isHeightEditing()?\"Height\":\"None\");\n            int size=map->GetBrushSize(),sizeY=map->GetBrushSizeY(),strength=map->GetBrushStrength();\n            const int maxSize=(std::max)(1,int(map->ModernBrushSizeLimit()));\n            const int maxStrength=(std::max)(1,int(map->ModernBrushStrengthLimit()));\n            if(ImGui::SliderInt(\"Radius X\",&size,0,maxSize))post(BrushSize,size);\n            if(ImGui::SliderInt(\"Radius Y\",&sizeY,0,maxSize))post(BrushSizeY,sizeY);\n            if(ImGui::SliderInt(\"Strength\",&strength,1,maxStrength))post(BrushStrength,strength);\n            if(ImGui::RadioButton(\"Circle\",map->GetBrushShape()==CTerrainAccessor::BRUSH_SHAPE_CIRCLE))post(BrushShape,0);\n            ImGui::SameLine();\n            if(ImGui::RadioButton(\"Square\",map->GetBrushShape()==CTerrainAccessor::BRUSH_SHAPE_SQUARE))post(BrushShape,1);\n            const char* names[]={\"Raise\",\"Lower\",\"Plateau\",\"Noise\",\"Smooth\"};\n            const DWORD modes[]={CTerrainAccessor::BRUSH_TYPE_UP,CTerrainAccessor::BRUSH_TYPE_DOWN,CTerrainAccessor::BRUSH_TYPE_PLATEAU,CTerrainAccessor::BRUSH_TYPE_NOISE,CTerrainAccessor::BRUSH_TYPE_SMOOTH};\n            for(int i=0;i<5;++i){\n                if(ImGui::RadioButton(names[i],map->isHeightEditing()&&map->ModernBrushType()==modes[i]))post(BrushType,i);\n            }"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex);",
    "new": "                static bool blankOnly=false;\n                ImGui::Checkbox(\"Only blank tiles\",&blankOnly);\n                if(ImGui::Button(\"Paint texture\"))post(PaintTexture,textureIndex|(blankOnly?512:0));"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "            button(\"Advanced attributes / spawns\",Attributes);",
    "new": "            button(\"Advanced attributes / spawns\",Attributes);\n            ImGui::EndDisabled();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "button(\"Terrain\",Terrain,ready);",
    "new": "ImGui::BeginDisabled(!ready);if(ImGui::Button(\"Terrain tools\",ImVec2(-1,0)))ImGui::SetWindowFocus(\"Terrain tools\");ImGui::EndDisabled();"
  },
  {
    "path": "ModernUI/ModernUI.cpp",
    "old": "#include \"../DataCtrl/MapAccessorOutdoor.h\"",
    "new": "#include \"../DataCtrl/MapAccessorOutdoor.h\"\n#include \"../DataCtrl/MapAccessorTerrain.h\""
  }
];
function patchFiles(sources){const result={...sources};for(const e of edits){if(typeof result[e.path]!=='string')throw Error('Missing input '+e.path);result[e.path]=patchText(result[e.path],e);}return result;}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const paths=[...new Set(edits.map(e=>e.path))];
function editorPath(root,relative){
    if(!paths.includes(relative))throw Error('Unexpected restore path: '+relative);
    const file=fs.realpathSync(path.join(root,'metin2_client','Srcs','Client','WorldEditor',relative));
    const rel=path.relative(root,file);
    if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Source outside isolated checkout: '+file);
    return file;
}
function writeAll(entries,key,rollbackKey){
    try{for(const entry of entries)fs.writeFileSync(entry.file,entry[key]);}
    catch(error){
        const failures=[];
        for(const entry of entries)try{fs.writeFileSync(entry.file,entry[rollbackKey]);}catch(e){failures.push(entry.file+': '+e.message);}
        if(failures.length)throw Error(error.message+'; rollback errors: '+failures.join('; '));
        throw error;
    }
}
function main(){
    const args=process.argv.slice(2);
    if(!args[0]||args.length>3||args[1]&&!['--check','--restore'].includes(args[1])||
        (args[1]==='--restore'&&!args[2])||(args[2]&&args[1]!=='--restore'))
        throw Error('Usage: node tools/install-imgui-terrain.js <AC_work-editor-test> [--check | --restore <backup>]');
    const root=fs.realpathSync(args[0]);
    if(path.basename(root).toLowerCase()!=='ac_work-editor-test')throw Error('Use isolated AC_work-editor-test only');
    if(args[1]==='--restore'){
        const backup=fs.realpathSync(args[2]);
        if(path.dirname(backup)!==root||!path.basename(backup).startsWith('amphy-imgui-terrain-backup-'))
            throw Error('Use a backup produced by this installer in the checkout root');
        const manifest=JSON.parse(fs.readFileSync(path.join(backup,'restore.json'),'utf8'));
        if(manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length||
            manifest.files.length>paths.length||new Set(manifest.files.map(e=>e.path)).size!==manifest.files.length)
            throw Error('Invalid restore manifest');
        const entries=manifest.files.map((e,i)=>{
            const file=editorPath(root,e.path),current=fs.readFileSync(file),original=fs.readFileSync(path.join(backup,i+'.bak'));
            if(sha(current)!==e.after||sha(original)!==e.before)throw Error('Restore refused: changed source or backup '+e.path);
            return {file,current,original};
        });
        writeAll(entries,'original','current');console.log('[OK] Restored '+entries.length+' source files');return;
    }
    const entries=paths.map(p=>({path:p,file:editorPath(root,p)}));
    for(const e of entries)e.original=fs.readFileSync(e.file);
    const sources=Object.fromEntries(entries.map(e=>[e.path,e.original.toString('latin1')]));
    if(!sources['MainFrm.cpp'].includes('case SetMapViewOption:')||
        !sources['ModernUI/ModernUI.cpp'].includes('mapDisplayControls(map,scene,inMap)')||
        !sources['MainFrm.cpp'].includes('ModernCancelObjectGesture()'))
        throw Error('Install W9 ImGui map files and map display first; do not rerun earlier stages');
    const patched=patchFiles(sources);
    for(const e of entries)e.updated=Buffer.from(patched[e.path],'latin1');
    const changed=entries.filter(e=>!e.original.equals(e.updated));
    if(!changed.length){console.log('[OK] ImGui terrain commands already installed');return;}
    if(args[1]==='--check'){console.log('[OK] All anchors validated; would update '+changed.map(e=>e.path).join(', '));return;}
    const backup=fs.mkdtempSync(path.join(root,'amphy-imgui-terrain-backup-'));
    const manifest={version:1,files:changed.map((e,i)=>{
        fs.writeFileSync(path.join(backup,i+'.bak'),e.original);
        return {path:e.path,before:sha(e.original),after:sha(e.updated)};
    })};
    fs.writeFileSync(path.join(backup,'restore.json'),JSON.stringify(manifest,null,2));
    writeAll(changed,'updated','original');
    console.log('[OK] ImGui terrain commands installed; backup '+backup);
    console.log('Rebuild WorldEditor Debug x64 only. Keep the existing physics DLL and previous executable.');
}
module.exports={patchFiles,edits};
if(require.main===module)main();
