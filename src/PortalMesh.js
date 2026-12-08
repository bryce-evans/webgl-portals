import * as THREE from 'three';
import {PortalMaterial} from './PortalMaterial.js';
import {isPortalVisible} from './PortalRenderer.js';

class PortalMesh extends THREE.Mesh {
  constructor(geometry, portal_material, options = {}) {
    /** Renders as the scene associated with input portal_material.
         * Gives the appearance of the mesh acting as a portal.
         *
         * Params:
         * ----------
         * geometry: THREE.Geometry
         *      Geometry that scene render gets projected to
         * portal_material: PortalMaterial
         *      Portal material to be rendered to this Mesh.
         *
         * Options:
         * -----------
         * show_wire_geometry: boolean (default=false)
         *      Shows a wireframe alongside the mesh to show the geometry of the portal area.
         * debug_width: int
         * debug_height: int
         *      Height and width of debug info to be rendered to.
         */

    console.assert(geometry instanceof THREE.BufferGeometry, 'geometry is not an instance of THREE.Geometry');
    console.assert(portal_material instanceof PortalMaterial, 'portal_material is not an instance of PortalMaterial');

    super(geometry, portal_material);

    // call showDebugUVs() to enable.
    this.show_debug_uvs = false;

    this.debug_width = options.debug_width || portal_material.resolution_width / 4;
    this.debug_height = options.debug_height || portal_material.resolution_height / 4;

    this.camera = this.material.camera;

    // A wireframe showing the geometry.
    this.wire = null;

    // TODO: compute this properly.
    this.is_planar = false;
  }

  wireGeometry() {
    const wireframe = new THREE.WireframeGeometry(this.geometry);
    const line = new THREE.LineSegments(wireframe);
    line.material.depthTest = true;
    // line.material.opacity = 0.5;
    line.material.color = new THREE.Color(0x0088ff);
    // line.material.transparent = true;
    return line;
  }

  update() {
    this.material.update();
  }

  isPortal() {
    return true;
  }

  getScene() {
    return this.material.getScene();
  }

  getScreenGeometry() {
    return this.screen_geometry;
  }

  getBufferImage() {
    return this.material.getBufferImage();
  }

  linkTwin(twin_p_mesh) {
    this.twin = twin_p_mesh;
  }

  /** Whether any drawable triangle can face this camera, including world transforms. */
  isVisible(camera) {
    return isPortalVisible(this, camera);
  }

  /**
     * True if the geometry is coplanar.
     * This technically only checks the normals so translations of the same plane are valid.
     * Allows for optimizations in rendering.
     */
  isPlanar() {
    // TODO: Allow this to be computed instead of manually set.
    return this.is_planar;
  }

  getClippingPlane() {
    if (!this.isPlanar) {
      console.warn('Generating single clipping plane for non-planar geometry.');
    }

    // Get first triangle from BufferGeometry
    const positionAttr = this.geometry.getAttribute('position');
    const indexAttr = this.geometry.index;

    // Get the three vertex indices of the first triangle
    const i0 = indexAttr ? indexAttr.getX(0) : 0;
    const i1 = indexAttr ? indexAttr.getX(1) : 1;
    const i2 = indexAttr ? indexAttr.getX(2) : 2;

    // Get the three vertices
    const a = new THREE.Vector3(
      positionAttr.getX(i0),
      positionAttr.getY(i0),
      positionAttr.getZ(i0)
    );
    const b = new THREE.Vector3(
      positionAttr.getX(i1),
      positionAttr.getY(i1),
      positionAttr.getZ(i1)
    );
    const c = new THREE.Vector3(
      positionAttr.getX(i2),
      positionAttr.getY(i2),
      positionAttr.getZ(i2)
    );

    // Calculate plane from three points
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const cross = new THREE.Vector3().crossVectors(ab, ac).normalize();

    return new THREE.Plane(cross, -(a.x * cross.x + a.y * cross.y + a.z * cross.z));
  }

  // Called only by the explicit portal pass, after a visible view is prepared.
  // Debug previews reuse its pixels rather than rendering the scene again.
  updateDebug(renderer, target, camera) {
    if (!this.debug_dom_el) return;
    if (!this.debug_image || this.debug_image.width !== target.width ||
        this.debug_image.height !== target.height) {
      this.debug_source.width = target.width;
      this.debug_source.height = target.height;
      this.debug_image = this.debug_source.getContext('2d').createImageData(target.width, target.height);
      this.debug_pixels = new Uint8Array(this.debug_image.data.buffer);
    }
    renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, this.debug_pixels);
    this.debug_source.getContext('2d').putImageData(this.debug_image, 0, 0);
    const preview = this.debug_canvas.getContext('2d');
    preview.setTransform(1, 0, 0, -1, 0, this.debug_height);
    preview.drawImage(this.debug_source, 0, 0, this.debug_width, this.debug_height);
    preview.resetTransform();

    const ctx = this.debug_canvas2d.getContext('2d');
    ctx.clearRect(0, 0, this.debug_width, this.debug_height);
    const positions = this.geometry.getAttribute('position');
    const indices = this.geometry.index;
    const points = this.debug_points;
    const count = indices ? indices.count : positions.count;
    for (let index = 0; index + 2 < count; index += 3) {
      for (let vertex = 0; vertex < 3; vertex++) {
        const point = points[vertex];
        point.fromBufferAttribute(positions, indices ? indices.getX(index + vertex) : index + vertex);
        point.applyMatrix4(this.matrixWorld).project(camera);
        point.x = (point.x + 1) * this.debug_width / 2;
        point.y = (1 - point.y) * this.debug_height / 2;
      }
      this._drawTriangle(this.debug_canvas2d, points[0], points[1], points[2]);
    }
  }

  /**
     * Draws a 2D triangle on a canvas.
     * Used in debugging portal UVs.
     */
  _drawTriangle(canvas, a, b, c) {
    if (!canvas.getContext) {
      console.error('cannot get context for ', canvas);
      return;
    }

    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#FF0000';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(a.x, a.y);
    ctx.stroke();
  }

  renderDebugUVs(show = true, container = undefined) {
    this.show_debug_uvs = show;
    if (!this.debug_dom_el && show) {
      const parent = container && (container[0] || container) || document.getElementById('debug_uvs') || document.body;
      this.debug_dom_el = document.createElement('div');
      this.debug_dom_el.className = 'debug_container';
      this.debug_canvas = document.createElement('canvas');
      this.debug_canvas2d = document.createElement('canvas');
      this.debug_canvas2d.className = 'overlay debug-portal-window';
      for (const canvas of [this.debug_canvas, this.debug_canvas2d]) {
        canvas.width = this.debug_width;
        canvas.height = this.debug_height;
        this.debug_dom_el.appendChild(canvas);
      }
      this.debug_source = document.createElement('canvas');
      this.debug_points = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      parent.appendChild(this.debug_dom_el);
    }
    if (this.debug_dom_el) this.debug_dom_el.hidden = !show;
  }
}

export {PortalMesh};
