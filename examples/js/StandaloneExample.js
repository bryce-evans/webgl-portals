/** A standalone render-to-texture cube: no portal framework is involved. */
import * as THREE from 'three';
import { OrbitControls } from '../../modules/three.js/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from '../../modules/three.js/examples/jsm/loaders/GLTFLoader.js';

class StandaloneExample {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x222222);
    document.querySelector('#main_canvas').appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 100);
    this.camera.position.set(15, 12, 15);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.minZoom = 0.5;
    this.controls.maxZoom = 3;
    this.controls.enablePan = false;
    this.controls.update();
    this.frozen = false;
    this.show_debug_uvs = false;
    this.targets = [];
    this.scenes = [];
    this.debugScenes = [];
    this.debugCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this.debugCamera.position.z = 1;
    this.projected = new THREE.Vector3();

    const shapes = [
      new THREE.BoxGeometry(4, 4, 4), new THREE.ConeGeometry(2.5, 5, 6),
      new THREE.DodecahedronGeometry(2.5), new THREE.IcosahedronGeometry(2.5),
      new THREE.TetrahedronGeometry(2.5), new THREE.TorusGeometry(2.5, 0.8, 16, 32)
    ];
    const rotations = [[0, Math.PI / 2, 0], [0, -Math.PI / 2, 0],
      [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0], [0, 0, 0], [0, Math.PI, 0]];
    for (let i = 0; i < 6; i++) {
      const scene = new THREE.Scene();
      const room = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10),
        new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(i / 6, 0.6, 0.6), side: THREE.BackSide }));
      scene.add(room);
      const subject = new THREE.Mesh(shapes[i], new THREE.MeshLambertMaterial({
        color: new THREE.Color().setHSL((i / 6 + 0.4) % 1, 0.9, 0.55), flatShading: true
      }));
      subject.position.z = -1;
      scene.add(subject);
      scene.add(new THREE.AmbientLight(0xffffff, 1.5));
      const light = new THREE.DirectionalLight(0xffffff, 2);
      light.position.set(1, 3, 5);
      scene.add(light);
      scene.rotation.set(...rotations[i]);
      this.scenes.push(scene);
      const target = new THREE.WebGLRenderTarget(1, 1);
      this.targets.push(target);
      const debug = new THREE.Scene();
      debug.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: target.texture })));
      const outline = new THREE.BufferGeometry();
      outline.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
      const lines = new THREE.LineSegments(outline, new THREE.LineBasicMaterial({ color: 0xff3030, depthTest: false }));
      lines.renderOrder = 1;
      debug.add(lines);
      this.debugScenes.push(debug);
    }

    // The front face retains the original baked Cornell-box example.
    new GLTFLoader().load(new URL('../rsc/models/cornell-box.glb', import.meta.url).href, (gltf) => {
      this.scenes[4].clear();
      this.scenes[4].add(gltf.scene);
    });
    this.cube = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10),
      this.targets.map(target => new THREE.MeshBasicMaterial({ map: target.texture })));
    this.scene.add(this.cube);
    this.scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(this.cube.geometry), new THREE.LineBasicMaterial({ color: 0xffffff })));
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', event => {
      if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) this.show_debug_uvs = !this.show_debug_uvs;
      }
      if (event.code === 'KeyF' && !event.repeat) this.frozen = !this.frozen;
    });
    this.resize();
    this.renderer.setAnimationLoop(() => this.render());
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const aspect = this.width / this.height;
    const halfHeight = 11 / Math.min(aspect, 1);
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    // Preserve the viewport aspect ratio in every texture, including portrait views.
    const scale = Math.min(1, 1024 / Math.max(this.width, this.height));
    for (const target of this.targets) target.setSize(Math.max(1, Math.round(this.width * scale)), Math.max(1, Math.round(this.height * scale)));
    this.needsTextureUpdate = true;
  }

  render() {
    this.controls.update();
    this.camera.updateMatrixWorld();
    const renderer = this.renderer;
    if (!this.frozen || this.needsTextureUpdate) {
      const geometry = this.cube.geometry;
      const positions = geometry.attributes.position;
      const uv = geometry.attributes.uv;
      for (let i = 0; i < positions.count; i++) {
        this.projected.fromBufferAttribute(positions, i).project(this.camera);
        uv.setXY(i, (this.projected.x + 1) / 2, (this.projected.y + 1) / 2);
      }
      uv.needsUpdate = true;
      for (let face = 0; face < 6; face++) {
        const outline = this.debugScenes[face].children[1].geometry.attributes.position;
        const indices = geometry.index;
        for (let triangle = 0; triangle < 2; triangle++) {
          for (let edge = 0; edge < 3; edge++) {
            for (let end = 0; end < 2; end++) {
              const vertex = indices.getX(face * 6 + triangle * 3 + (edge + end) % 3);
              outline.setXYZ(triangle * 6 + edge * 2 + end, uv.getX(vertex) * 2 - 1, uv.getY(vertex) * 2 - 1, 0.01);
            }
          }
        }
        outline.needsUpdate = true;
        renderer.setRenderTarget(this.targets[face]);
        renderer.render(this.scenes[face], this.camera);
      }
      this.needsTextureUpdate = false;
    }
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, this.width, this.height);
    renderer.render(this.scene, this.camera);
    if (this.show_debug_uvs) {
      const tileWidth = Math.floor(this.width / 6);
      const tileHeight = Math.min(Math.floor(tileWidth * this.height / this.width), Math.floor(this.height / 3));
      renderer.setScissorTest(true);
      for (let i = 0; i < 6; i++) {
        renderer.setViewport(i * tileWidth, 0, tileWidth, tileHeight);
        renderer.setScissor(i * tileWidth, 0, tileWidth, tileHeight);
        renderer.render(this.debugScenes[i], this.debugCamera);
      }
      renderer.setScissorTest(false);
    }
  }
}

window.demo = new StandaloneExample();
