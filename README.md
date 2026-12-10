# WebGL Portals

A framework built ontop of Three.js for adding portals into a WebGL scene.

Portals allow for the appearance of windows into alternate scenes, or a portal into another location in the main scene.

Rendering is explicit: call `renderPortals` once immediately before rendering
the containing scene. Mesh, layout, and material callbacks never render portal
scenes themselves.

```js
import {renderPortals} from './src/PortalRenderer.js';

const cube_scenes = [];
for (let i = 0; i < CubePortalLayout.maxScenes(); i++) {
  cube_scenes.push(new RandomGeometryScene({size: 5}));
}
const portal_cube = new CubePortalLayout(cube_scenes, camera, renderer, {size: 10});
scene.add(portal_cube);

function draw() {
  // Update animations and camera controls first.
  renderPortals(scene, camera, renderer);
  renderer.render(scene, camera);
}
```

The same call discovers standalone `PortalMesh` instances, layout children, and
nested portals. It skips invisible ancestors, mesh/camera layer mismatches,
out-of-frustum meshes (unless `frustumCulled` is false), and back-facing triangles
according to each material's `side`. Facing uses world transforms and the actual
perspective camera position or orthographic viewing direction. Parent layers do
not mask children, matching Three.js. This is conservative visibility, not
occlusion detection. `PortalMesh.isVisible(camera)` uses the same rules.

Within one call, visible materials sharing the **same scene object, camera
object, and compatible render-target configuration** share one rendered texture.
Sharing a model asset alone does not merge views. Each view uses its material's
camera; the renderer does not create per-face cameras. Every invocation starts a
fresh pass, so animation, camera movement, and scene replacement are reflected.
Scratch storage is reused and bounded; it retains no scenes after the call.

Nested views are prepared before their consumers. A recursive scene/camera
dependency is cut by temporarily hiding the cyclic portal surface during that
inner render, then restoring it for the containing view. This prevents both
unbounded recursion and framebuffer texture feedback; it does not implement
infinite recursive portals. Render-target binding (including cube face and mip
level) is restored even if rendering throws.

`PortalMaterial.buffer_texture` is always that material's active owned target;
`map` may borrow another visible material's texture. Dispose a material with
`material.dispose()`, which releases **all its owned targets**, never its borrowed
map or scene. Do not separately dispose those targets. Target resolution defaults
to 1024 × 1024 with up to four MSAA samples; layout creation does not scale it
with device pixel ratio.

Applications can supply `scene.userData.portalRenderTargetOptions` with
`resolution_width`, `resolution_height`, and `antialias`. Missing fields fall
back to the material's constructor options, then framework defaults. Device
detection and scene policy belong to the application, not the framework.
`material.getRenderTarget(incomingScene)` returns a cached target for that
profile without changing the installed scene's target. Warm the incoming scene
there before assigning `material.scene = incomingScene`; assignment activates
the prepared target. Targets are cached by dimensions and sample count for the
material's lifetime, so applications should use a small fixed set of profiles.
Sharing still requires compatible targets. `renderPortals` remains synchronous
and does not replace an application's readiness contract.

Portal composites preserve the rendered scene's alpha, with premultiplied color
converted correctly between linear and output color spaces. Clear transparent
scenes to black with zero alpha. The nearest portal copies its RGBA rather than
blending with hidden portal faces; opaque scene backgrounds remain opaque.

The bundled Three.js WebGL renderer also accepts optional
`scene.userData.transmissionRenderTargetOptions` (`width`, `height`, `samples`)
for glass's separate transmission framebuffer. Explicit `samples: 0` disables
its MSAA; absent options preserve Three.js's four-sample, viewport-sized defaults.
This is independent of portal-target MSAA and never changes renderer-global
settings. Rebuild Three.js distributions with its `npm run build` after changing
the source; publish nested dependency revisions before their containing repo.

`renderDebugUVs(true, container)` lazily creates 2D previews. Only visible portal
previews are updated, by reading the already-rendered target and projecting UV
outlines. Debugging adds pixel readback work but no extra scene renders or WebGL
contexts. Production rendering does not recompute geometry UVs.

### Running the demos

See the [demo gallery](examples/README.md) for all nine examples, animated GIFs,
controls, and verification notes. From this repository's root:

```sh
git submodule update --init --recursive
npm --prefix modules/three.js ci
npm --prefix modules/three.js run build
python3 -m http.server 8767
```

Open `http://localhost:8767/examples/`. The framework and examples are native
browser ES modules; only the bundled Three.js dependency has a build step.
Each example uses a relative import map and also works when this repository is
served below a containing site's URL prefix.

### Features
* Perspective correct textures through multiple layers of portals.
* Clean mesh clipping when entering a portal.
* Shaders extend Three.js base shaders to allow normal features and params to be used.


### Example scene ownership

`examples/js/utils/RandomGeometryScene.js` imports `three` through the same import
map as the framework and supplies geometry, materials, and lighting only. It has
no dependencies on a containing website. Applications can extend this scene to
add their own hover or animation policy without modifying the shared example.

Pass `geometryType` to choose the subject instead of randomizing it:
`new RandomGeometryScene({ size: 5, geometryType: 'cone' })`.
`RandomGeometryScene.geometryTypes` lists the supported names: `box`, `cone`,
`dodecahedron`, `icosahedron`, `tetrahedron`, and `torus`. Missing or unknown names
keep the random selection; colors remain random in either mode.


### Structure and classes
The core components of the Portals framework extends Three.js classes: Material, Mesh, and Group.

#### PortalMaterial
Extends `THREE.Material`. A material that can be added to a PortalMesh to make it act like a portal. It dynamically updates to give the allusion of a 3D scene inside of the mesh the material is attached to.

#### PortalMesh
Extends `THREE.Mesh`. Requires a PortalMaterial to be attached. Makes the mesh act like a portal with the texture updating to the scene inside the associated PortalMaterial.

#### PortalLayout
Extends `THREE.Group`. A group of portals in a preset configuration. This is mostly useful for having all portals in a scene update with common changes. Several Three.js geometry primitives are included, as well as utils to split up additional geometric shapes and quickly create a unique scene inside each face.

#### LinkedMesh [WIP]
Extends `THREE.Mesh`. When an object passes through a portal and comes through the outgoing side, it is temporarily duplicated to render on both ends smoothly. `LinkedMesh` allows for this to be abstracted away so that only a single object needs to be updated and linked meshes are kept in sync under the hood.

### Scene Requirements & Limitations
The following should not happen and behavior is undefined:
* Portals cannot have intersections enabled and intersect another portal.
* An object cannot be touching two or more portals at the same time. 
* At each step in time that a mesh is intersecting with a portal, it cannot be intersecting any other part of the portal plane (extended infinitely past the portal mesh) that is not part of the mesh itself, e.g. a horseshoe cannot dip one end in while the other end extends and wraps around the backside.


### Feature Requests & Future Work
* Recursive portal imagery beyond the finite cycle cutoff.
* LinkedMesh - An abstraction to treat a mesh rendered in multiple scenes as a single object.
  * Updates to base apply to all others relative to their respective bases. As an object approaches a portal,
    the linked object behind the portal also moves closer, such that at intersection, both objects pass through the same way.
* Physics engine for use in demos
  * Collision detection with portals

### Resources & References

A collection of tutorials and demos whose concepts and/or techniques are integrated and make Portals.js possible.

* Render to Texture
  https://gamedevelopment.tutsplus.com/tutorials/quick-tip-how-to-render-to-a-texture-in-threejs--cms-25686

* Frame Buffer to Canvas Example
  https://threejs.org/examples/webgl_framebuffer_texture

* Clipping
  https://threejs.org/examples/webgl_clipping.html

* Multiple Scenes
  https://threejsfundamentals.org/threejs/lessons/threejs-multiple-scenes.html

* Physics Engine: Ammo.js demo
  http://kripken.github.io/ammo.js/examples/webgl_demo/ammo.html
  https://github.com/schteppe/ammo.js-demos

* Shaders
  * Fire https://www.shadertoy.com/view/MdKfDh
  * Water http://glslsandbox.com/e#39055.2