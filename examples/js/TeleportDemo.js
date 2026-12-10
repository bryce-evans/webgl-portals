import * as THREE from 'three';
import { renderPortals } from '../../src/PortalRenderer.js';
import { Controls } from './utils/Controls.js';
import { PortalMesh } from '../../src/PortalMesh.js';
import { PortalMaterial } from '../../src/PortalMaterial.js';

class TeleportDemo {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 300);
    this.camera.position.set(0, 5, 32);
    this.controls = new Controls(this.camera, this.renderer);
    this.controls.orbit_controls.target.set(0, 0, -4);
    this.controls.addListeners();
    this.worldIndex = 0;
    this.worldNames = ['Stone', 'Emerald'];
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    this.worlds = [0, 1].map(index => {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(index ? 0x092e36 : 0x242630);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2));
      const light = new THREE.DirectionalLight(0xffffff, 3);
      light.position.set(4, 12, 10);
      scene.add(light);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshPhongMaterial({ color: index ? 0x126655 : 0x555563 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -10;
      scene.add(floor);
      for (let i = 0; i < 24; i++) {
        const material = new THREE.MeshPhongMaterial({ color: index ? new THREE.Color().setHSL(0.43 + (i % 4) * 0.025, 0.7, 0.45) : new THREE.Color().setHSL(0.6, 0.07, 0.25 + (i % 5) * 0.1) });
        const cube = new THREE.Mesh(geometry, material);
        cube.position.set((i % 6 - 2.5) * 6, -6 + Math.floor(i / 6) * 4, -8 - Math.floor(i / 6) * 8);
        cube.rotation.set(i * 0.2, i * 0.4, 0);
        cube.scale.setScalar(2 + (i % 3));
        scene.add(cube);
      }
      return scene;
    });
    this.scene = this.worlds[0];
    const portalGeometry = new THREE.CircleGeometry(5, 64);
    portalGeometry.scale(1, 1.6, 1);
    const material = new PortalMaterial(this.worlds[1], this.camera, this.renderer);
    material.side = THREE.DoubleSide;
    this.portal = new PortalMesh(portalGeometry, material, { debug_height: 192, debug_width: 192 });
    this.portal.renderDebugUVs(true);
    this.scene.add(this.portal);
    const ringGeometry = new THREE.RingGeometry(5, 5.2, 96);
    ringGeometry.scale(1, 1.6, 1);
    this.ring = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({ color: 0xffaa33, side: THREE.DoubleSide }));
    this.scene.add(this.ring);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    let start = null;
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary) {
        start = null;
      } else if (event.button === 0) {
        start = { x: event.clientX, y: event.clientY, id: event.pointerId, dragged: false };
      }
    });
    canvas.addEventListener('pointermove', event => {
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) start.dragged = true;
    });
    canvas.addEventListener('lostpointercapture', () => { start = null; });
    canvas.addEventListener('pointercancel', () => { start = null; });
    canvas.addEventListener('pointerup', event => {
      if (!start || start.id !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      const dragged = start.dragged;
      start = null;
      if (dragged || moved > 5) return;
      const rect = canvas.getBoundingClientRect();
      this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      this.scene.updateMatrixWorld();
      this.camera.updateMatrixWorld();
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.scene.children, false)[0];
      if (hit && hit.object === this.portal) this.teleport();
    });
  }

  teleport() {
    this.worldIndex = 1 - this.worldIndex;
    this.scene = this.worlds[this.worldIndex];
    // Both worlds share coordinates, so entering preserves the exact view seen
    // through the aperture. Move the doorway too, allowing a return trip.
    this.scene.add(this.portal, this.ring);
    this.portal.material.scene = this.worlds[1 - this.worldIndex];
    this.ring.material.color.setHex(this.worldIndex ? 0x66ccff : 0xffaa33);
    document.getElementById('world-name').textContent = this.worldNames[this.worldIndex];
    renderPortals(this.scene, this.camera, this.renderer);
  }

  render() {
    const frame = () => {
      this.controls.update(this.scene);
      if (!this.controls.frozen) renderPortals(this.scene, this.camera, this.renderer);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(frame);
    };
    frame();
  }
}

export { TeleportDemo };
