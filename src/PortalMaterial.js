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
    const antialias = options.antialias ?? true;
    const resolution_width = options.resolution_width || 1024;
    const resolution_height = options.resolution_height || 1024;

    const buffer_texture = new THREE.WebGLRenderTarget(resolution_width, resolution_height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
      samples: antialias ? Math.min(4, renderer.capabilities.maxSamples) : 0
    });
    buffer_texture.name = name;
    buffer_texture.texture.image.name = name;
    buffer_texture.texture.colorSpace = THREE.SRGBColorSpace;
    this.name = name;

    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;

    this.antialias = antialias;
    this.resolution_width = resolution_width;
    this.resolution_height = resolution_height;

    this.buffer_texture = buffer_texture;
    this.portalViewport = {value: new THREE.Vector4()};

    this.map = this.buffer_texture.texture;
    this.clippingPlanes = options.clipping_plane ? [options.clipping_plane] : [];
    this.clipShadows = options.clip_shadows | false;
  }

  dispose() {
    // map may belong to another portal. Only this material owns this target.
    this.buffer_texture.dispose();
    super.dispose();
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
        `vec4 texelColor = texture2D( map, (gl_FragCoord.xy - portalViewport.xy) / portalViewport.zw ); \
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
