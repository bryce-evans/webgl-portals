# WebGL Portals demos

[View the browser gallery](index.html) for the same descriptions, controls, and
animated previews without a Markdown renderer.

Nine runnable examples, with GIFs recorded from the actual Chromium pages. Each
preview links to its HTML demo. The recordings are 640 × 480, approximately
12 fps, and loop; generated scene colors and geometry may differ on reload.

## Run locally

From the **webgl-portals repository root**:

```sh
git submodule update --init --recursive
npm --prefix modules/three.js ci
npm --prefix modules/three.js run build
python3 -m http.server 8767
```

Open `http://localhost:8767/examples/`. The portal framework and demos are browser
ES modules: they have no application bundling step. The build command above
rebuilds the bundled Three.js distributions. Use an HTTP server and a browser
with WebGL 2; opening the HTML with `file://` is not supported. Hard-reload after
editing when using Python's cacheable development server.

When served from the containing website, the same pages work under
`/webgl-portals/examples/`. Imports and assets are relative, and every page's
import map supplies one Three.js identity to the framework and its controls.

## Portal cube

[Open `portal_cube_demo.html`](portal_cube_demo.html)

Six separate scenes appear inside the six faces of a cube. Orbiting reveals how
screen-projected portal textures maintain the illusion of depth rather than
behaving like pictures pasted onto the faces.

**Controls:** drag to orbit, scroll to zoom, hold **Space** for render-target/UV
previews, **F** to freeze/unfreeze portal textures.

[![Orbiting a cube containing six independent colored rooms](gifs/portal_cube_demo.gif)](portal_cube_demo.html)

## Single portal mesh

[Open `portal_mesh_demo.html`](portal_mesh_demo.html)

A plane is a window into a separate scene containing a blue dodecahedron. Orbit
to see the aperture change shape while its contents retain their 3D perspective.
The plane is front-facing: viewing its back hides the portal.

**Controls:** drag to orbit, scroll to zoom, hold **Space** for texture/UV preview,
**F** to freeze/unfreeze portal textures.

[![Orbiting a planar portal into a blue dodecahedron scene](gifs/portal_mesh_demo.gif)](portal_mesh_demo.html)

## Portal picking

[Open `portal_picker_demo.html`](portal_picker_demo.html)

The orange oval reveals colored objects in another scene, surrounded by gray
objects in the outer scene. Picking follows the visible portal into its scene;
foreground objects still take precedence. Hover highlights an object, and a
click or tap marks it white for the rest of the page session.

**Controls:** hover to highlight, click/tap to mark; drag to orbit without
selecting, scroll to zoom, hold **Space** for texture preview, **F** to freeze.

[![Selecting objects through an oval portal and orbiting the result](gifs/portal_picker_demo.gif)](portal_picker_demo.html)

## Portal cube picking

[Open `portal_picker_cube_demo.html`](portal_picker_cube_demo.html)

Extends picking to a cube whose faces lead to independent collections of boxes.
Selection is restricted to the scene behind the face under the pointer, rather
than selecting objects from every scene occupying the same coordinates.

**Controls:** hover to highlight, click/tap to mark white; drag to orbit, scroll
to zoom, hold **Space** for face textures, **F** to freeze.

[![Selecting boxes through different portal cube faces](gifs/portal_picker_cube_demo.gif)](portal_picker_cube_demo.html)

## Perspective projection comparison

[Open `perspective_camera_test.html`](perspective_camera_test.html)

Both views share the same scenes and camera pose. The left uses ordinary texture
interpolation for screen-projected UVs; the right uses the framework's corrected
projection. Orbit to see the left-hand distortion. Switching both views to an
orthographic camera removes the perspective interpolation difference.

**Controls:** drag either view to orbit both, scroll to zoom, choose
**Perspective** or **Orthographic** in the camera selector.

[![Comparing uncorrected and corrected projection while orbiting and switching cameras](gifs/perspective_camera_test.gif)](perspective_camera_test.html)

## Clipping planes

[Open `clipping_planes_demo.html`](clipping_planes_demo.html)

Two animated knots move through portal planes. Complementary material clipping
planes split each knot into a cyan exterior and an orange or blue interior,
which is visible through its portal. This is real geometry clipping, not a
cross-fade. The GIF captures a full in/out oscillation.

**Controls:** animation runs automatically; drag to orbit, scroll to zoom, hold
**Space** for portal textures, **F** to freeze portal textures while the exterior
animation continues.

[![Animated knots changing from cyan to orange and blue as they cross portal planes](gifs/clipping_planes_demo.gif)](clipping_planes_demo.html)

## Teleport between scenes

[Open `teleport_demo.html`](teleport_demo.html)

The oval previews the other world. Clicking it changes the active scene from
**Stone** to **Emerald**, preserving the camera pose and moving the doorway with
you so another click returns. The world name and doorway color indicate which
scene is active. This is click/tap travel, not first-person walking or collision
physics.

**Controls:** click/tap the oval to travel, drag to orbit, scroll to zoom, hold
**Space** for the destination texture, **F** to freeze portal textures. A drag,
cancelled pointer, or multi-pointer gesture does not trigger travel.

[![Entering the Emerald world and returning through the doorway to Stone](gifs/teleport_demo.gif)](teleport_demo.html)

## Linked mesh crossing

[Open `linked_mesh.html`](linked_mesh.html)

A textured cube and its linked copy are transformed between two differently
oriented portals. Complementary clipping keeps the two visible halves aligned.
Dragging the cube through a portal and releasing transfers the transform handles
to the destination copy. Portal cameras use the same source-to-destination
mapping as the object. Clipping uses infinite planes; this is not a finite-
aperture collision simulation or an implementation of the unfinished
`LinkedMesh` framework class.

**Controls:** drag the blue local **Z** handle toward/through the source portal;
release beyond it to transfer control. **Q** switches local/world axes,
**W/E/R** choose translation/rotation/scale, **C** switches camera projection.
Drag elsewhere to orbit; scroll to zoom.

[![Dragging a textured cube through a linked portal and transferring its transform handles](gifs/linked_mesh.gif)](linked_mesh.html)

## Standalone render-to-texture cube

[Open `standalone_demo.html`](standalone_demo.html)

An independent implementation of the basic technique without importing the
portal framework. Six render targets feed six cube faces, with UVs projected
from an orthographic camera. One face loads the bundled Cornell room. The
optional bottom strip shows all six textures and their red UV outlines using
the same WebGL renderer.

**Controls:** drag to orbit, scroll to zoom, press **Space** to toggle the texture
strip, **F** to freeze/unfreeze both textures and projected UVs. Unlike the other
texture-preview demos, Space is a toggle here, not a held key.

[![Orbiting the standalone cube and showing its six texture and UV previews](gifs/standalone_demo.gif)](standalone_demo.html)

## Verification and recording

Verified in desktop Chromium: all nine pages render, their demonstrated
interactions work, and final runs report no page errors or failed asset requests.
Checks included picking through portals, drag/cancel suppression, linked-handle
transfer, round-trip teleporting, projection switching, texture debug/freeze,
and viewport resizing. Touch selection/cancellation was additionally exercised
with synthetic pointer events; this is not physical-device testing.

GIFs in `gifs/` were recorded from live browser interactions, not reconstructed
from mock scenes. To refresh one, record its page at 800 × 600 with the controls
above, then encode the capture with FFmpeg:

```sh
ffmpeg -i recording.webm \
  -filter_complex '[0:v]fps=12,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3' \
  -loop 0 gifs/portal_cube_demo.gif
```

Use the matching HTML basename for each GIF. Keep the existing page and asset
URLs when updating examples.
