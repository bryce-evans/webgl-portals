import * as THREE from 'three';
import { renderPortals } from '../../src/PortalRenderer.js';
import { Controls } from './utils/Controls.js';
import { PortalMaterial } from '../../src/PortalMaterial.js';
import { PortalMesh } from '../../src/PortalMesh.js';

class ClippingPlanesDemo {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.localClippingEnabled = true;
    document.body.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x20252d);
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 300);
    this.camera.position.set(18, 12, 38);
    this.controls = new Controls(this.camera, this.renderer);
    this.controls.addListeners();
    const illuminate = scene => {
      scene.add(new THREE.HemisphereLight(0xffffff, 0x3c5066, 2));
      const light = new THREE.DirectionalLight(0xffffff, 2);
      light.position.set(0, 10, 15);
      scene.add(light);
    };
    illuminate(this.scene);
    const grid = new THREE.GridHelper(50, 25, 0x778899, 0x444c58);
    grid.position.y = -8;
    this.scene.add(grid);
    const portalGeometry = new THREE.CircleGeometry(7, 96);
    const ringGeometry = new THREE.RingGeometry(7, 7.2, 96);
    const knotGeometry = new THREE.TorusKnotGeometry(3.4, 1, 160, 16, 2, 3);
    this.pairs = [0xff9933, 0x3399ff].map((color, index) => {
      const innerScene = new THREE.Scene();
      innerScene.background = new THREE.Color(index ? 0x102a40 : 0x382216);
      illuminate(innerScene);
      const material = new PortalMaterial(innerScene, this.camera, this.renderer);
      material.side = THREE.DoubleSide;
      const portal = new PortalMesh(portalGeometry, material, { debug_height: 192, debug_width: 192 });
      portal.position.x = index ? 8.5 : -8.5;
      this.scene.add(portal);
      portal.renderDebugUVs(true);
      const ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      ring.position.copy(portal.position);
      this.scene.add(ring);
      portal.updateWorldMatrix(true, false);
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0).applyMatrix4(portal.matrixWorld);
      const outside = new THREE.Mesh(knotGeometry, new THREE.MeshPhongMaterial({ color: 0x33eeee, side: THREE.DoubleSide, clippingPlanes: [plane] }));
      const inside = new THREE.Mesh(knotGeometry, new THREE.MeshPhongMaterial({ color, side: THREE.DoubleSide, clippingPlanes: [plane.clone().negate()] }));
      outside.position.x = inside.position.x = portal.position.x;
      this.scene.add(outside);
      innerScene.add(inside);
      return { portal, plane, outside, inside };
    });
    this.startedAt = performance.now();
  }

  render() {
    const frame = () => {
      const time = (performance.now() - this.startedAt) / 1000;
      this.controls.update(this.scene);
      for (let index = 0; index < this.pairs.length; index++) {
        const { outside, inside } = this.pairs[index];
        outside.position.z = Math.sin(time * 0.7 + index * Math.PI) * 5;
        outside.rotation.set(time * 0.23, time * 0.31, 0);
        inside.position.copy(outside.position);
        inside.quaternion.copy(outside.quaternion);
      }
      if (!this.controls.frozen) renderPortals(this.scene, this.camera, this.renderer);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(frame);
    };
    frame();
  }
}

export { ClippingPlanesDemo };
