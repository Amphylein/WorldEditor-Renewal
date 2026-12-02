# Experimental WoW GPU terrain material integration

Requires the existing WSB1 patch and read-only editor guards. Shared native source corresponds to AC_work feature/wow-terrain-blending candidate b2f343f2345f6f3d60f43fdaf263b85e7ba464c0. Install after closing the editor and debugger. No physics, Granny or UI overlay is restaged.

```powershell
node --test tools/wow-terrain-material.test.js
node tools/install-wow-terrain-materials.js "$AC" --check
node tools/install-wow-terrain-materials.js "$AC"
powershell -ExecutionPolicy Bypass -File tools/build-staged-editor.ps1 -AC "$AC" -ExeName WorldEditor_WowMaterial_x64.exe -Install -Launch
```

The exporter must first capture original terrain materials and install WMT1/WTX1 assets. Up to four layers per MCNK, original MCAL/height channels and MCCV, per-layer UV and native fog approximation. Missing or invalid assets or GPU shader failure use WSB1 fallback. Look for WoW material: loaded / GPU ready in logs. Source HLSL and native Windows D3D9 execution are not yet verified. Ground Effects, original WoW environmental lighting, and editable imported material painting remain pending. Existing imported material painting stays read-only.
