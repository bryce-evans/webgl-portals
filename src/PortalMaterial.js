import * as THREE from 'three';

/** Represents an animated material derived from rendering an offscreen scene.
 *
 * Params:
 *
 * scene: THREE.Scene
 *      Scene to render inside the window.
 * renderer: THREE.Renderer
 *      Renderer to use for rendering the scene.
 *
 * Options:
 *
 * transform: THREE.Euler
 *      Rotation of the scene so it appears in the correct orientation for target portal geometry
 *
 * antialias: boolean (default=true)
 *      Uses up to 4 MSAA samples, capped by renderer support; false disables MSAA.
 *
 * resolution_width: int
 * resolution_height: int
 *      Height and width resolution of the render. Should usually be the same as the main window.
 */
class PortalMaterial extends THREE.MeshBasicMaterial {
  constructor(scene, camera, renderer, options = {}) {
    console.assert(scene instanceof THREE.Scene, 'scene is not instance of THREE.Scene.');
    console.assert(camera instanceof THREE.Camera, 'camera is not instance of THREE.Camera');
    console.assert(renderer instanceof THREE.WebGLRenderer, 'renderer is not an instance of THREE.WebGLRenderer');

    const name = options.name || '';

    super();
    // Copy the nearest portal's RGBA, not a blend with scenes behind the cube.
    // Offscreen draws accumulate premultiplied color; preserve their coverage.
    this.transparent = true;
    this.blending = THREE.NoBlending;
    this.premultipliedAlpha = true;
    this.name = name;
    this.camera = camera;
    this.renderer = renderer;
    this.targetOptions = options;
    this.renderTargets = [];
    this.scene = scene;
    this.portalViewport = {value: new THREE.Vector4()};

    this.map = this.buffer_texture.texture;
    this.clippingPlanes = options.clipping_plane ? [options.clipping_plane] : [];
    this.clipShadows = options.clip_shadows | false;
  }

  dispose() {
    // map can borrow another portal's texture. Release only our owned targets.
    for (const target of this.renderTargets) target.dispose();
    this.renderTargets.length = 0;
    super.dispose();
  }

  get scene() {
    return this._scene;
  }

  set scene(scene) {
    this._scene = scene;
    this.buffer_texture = this.getRenderTarget(scene);
    this.resolution_width = this.buffer_texture.width;
    this.resolution_height = this.buffer_texture.height;
    this.antialias = this.buffer_texture.samples > 0;
    this.map = this.buffer_texture.texture;
  }

  getRenderTarget(scene) {
    const options = scene.userData.portalRenderTargetOptions || this.targetOptions;
    const width = options.resolution_width ?? this.targetOptions.resolution_width ?? 1024;
    const height = options.resolution_height ?? this.targetOptions.resolution_height ?? 1024;
    const antialias = options.antialias ?? this.targetOptions.antialias ?? true;
    const samples = antialias ? Math.min(4, this.renderer.capabilities.maxSamples) : 0;
    for (const target of this.renderTargets) {
      if (target.width === width && target.height === height && target.samples === samples) return target;
    }
    // Keep each quality profile warm across stage changes. Preparation must not
    // resize a target still displaying an installed scene (or borrowed by a peer).
    const target = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      samples
    });
    target.name = this.name;
    target.texture.image.name = this.name;
    this.renderTargets.push(target);
    return target;
  }

  getScene() {
    return this.scene;
  }

  getBufferImage() {
    return this.buffer_image;
  }

  setCamera(cam) {
    this.camera = cam;
  }

  update() {
  }

  /**
   * @override
   * Removes affine correction (already applied when rendering internal portal scene).
   */
  onBeforeCompile(shader) {
    shader.uniforms.portalViewport = this.portalViewport;
    shader.fragmentShader = 'uniform vec4 portalViewport;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 texelColor = texture2D( map, (gl_FragCoord.xy - portalViewport.xy) / portalViewport.zw );
        // Unpremultiply in linear light before Three's output color conversion.
        // premultiplied_alpha_fragment reapplies coverage in the output space.
        texelColor.rgb = texelColor.a > 0.0 ? texelColor.rgb / texelColor.a : vec3(0.0);
        diffuseColor *= texelColor;`,
      );
  }

  // This callback only supplies shader coordinates; offscreen rendering belongs
  // exclusively to renderPortals(), including for nested target-sized views.
  onBeforeRender(renderer) {
    renderer.getCurrentViewport(this.portalViewport.value);
  }
}

export {PortalMaterial};
