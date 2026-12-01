# W9 — Sky, clouds and character light

After W9_IMGUI_ENVIRONMENT_PREVIEW. Adds skybox mode and scale,
cloud scale, height, tiling, scroll speed and both native colors,
separate character-light diffuse/ambient/enable, and eight editable
image resource paths (six sky faces, cloud, main flare).
Paths must resolve to real loaded graphics resources, and empty
replacement is refused because the native renderer skips empty paths.
Textured mode requires all six faces. Inconsistent or empty diffuse
sky gradient layouts are refused. Existing gradient stops are preserved.
The shared MSENV direction is synchronized when editing direction.
The old SkyBox.cpp cache hit skipped face/cloud assignment; it now
sets the requested name even for already loaded images.

Live previews only. No change to map files or physics. Clouds' second
color is stored but the native renderer currently uses the first color.
Sky gradient stops and clearing textures are still separate tasks.
No native compile or graphical acceptance claimed.

    node --test .\tools\imgui-environment-sky.test.js
    node .\tools\install-imgui-environment-sky.js "$AC" --check
    node .\tools\install-imgui-environment-sky.js "$AC"

Test with an existing valid sky layout; switch from texture A to B
and back, reuse one texture for several faces, invalid paths, mode
switch, cloud motion and lighting, map switch and resize.
