import * as THREE from 'three';
import { renderPortals } from '../../src/PortalRenderer.js';
import { CubePortalLayout } from '../../src/layouts/CubePortalLayout.js';
import { RandomGeometryScene } from './utils/RandomGeometryScene.js';
import { OrbitControls } from '../../modules/three.js/examples/jsm/controls/OrbitControls.js';

class CubeScene {
    constructor(target, scenes, corrected) {
        this.target = target;
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setClearColor(0x222222);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        target.appendChild(this.renderer.domElement);
        this.scene = new THREE.Scene();
        this.perspectiveCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        this.orthographicCamera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 1000);
        this.camera = this.perspectiveCamera;
        this.camera.position.set(18, 14, 22);
        this.camera.lookAt(0, 0, 0);
        this.portal = new CubePortalLayout(scenes, this.camera, this.renderer, { size: 10 });
        if (!corrected) {
            // Ordinary perspective interpolation warps already-projected screen UVs.
            for (const material of this.portal.portal_materials) material.onBeforeCompile = () => {};
        }
        this.scene.add(this.portal);
        this.scene.add(this.portal.wireGeometry());
        this.projected = new THREE.Vector3();
        this.resize();
    }

    resize() {
        const width = this.target.clientWidth;
        const height = this.target.clientHeight;
        const aspect = width / height;
        this.perspectiveCamera.aspect = aspect;
        this.perspectiveCamera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI / 8) / Math.min(aspect, 1)));
        this.perspectiveCamera.updateProjectionMatrix();
        const halfHeight = 11 / Math.min(aspect, 1);
        this.orthographicCamera.left = -halfHeight * aspect;
        this.orthographicCamera.right = halfHeight * aspect;
        this.orthographicCamera.top = halfHeight;
        this.orthographicCamera.bottom = -halfHeight;
        this.orthographicCamera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    updateUncorrectedUVs() {
        this.camera.updateMatrixWorld();
        this.scene.updateMatrixWorld(true);
        for (const portal of this.portal.getPortals()) {
            const position = portal.geometry.attributes.position;
            const uv = portal.geometry.attributes.uv;
            for (let i = 0; i < position.count; i++) {
                this.projected.fromBufferAttribute(position, i).applyMatrix4(portal.matrixWorld).project(this.camera);
                uv.setXY(i, (this.projected.x + 1) / 2, (this.projected.y + 1) / 2);
            }
            uv.needsUpdate = true;
        }
    }
}

class PerspectiveCameraTest {
    constructor() {
        const scenes = RandomGeometryScene.geometryTypes.map(geometryType => new RandomGeometryScene({ size: 5, geometryType }));
        this.scene_left = new CubeScene(document.querySelector('#uncorrected'), scenes, false);
        this.scene_right = new CubeScene(document.querySelector('#corrected'), scenes, true);
        this.controls = new OrbitControls(this.scene_left.camera, document.querySelector('#comparison'));
        this.controls.enablePan = false;
        this.controls.minDistance = 17;
        this.controls.maxDistance = 65;
        this.controls.minZoom = 0.5;
        this.controls.maxZoom = 2;
        this.controls.update();
        document.querySelector('#projection').addEventListener('change', event => this.setProjection(event.target.value));
        window.addEventListener('resize', () => {
            this.scene_left.resize();
            this.scene_right.resize();
        });
    }

    setProjection(projection) {
        const oldCamera = this.scene_left.camera;
        for (const view of [this.scene_left, this.scene_right]) {
            view.camera = projection === 'orthographic' ? view.orthographicCamera : view.perspectiveCamera;
            view.camera.position.copy(oldCamera.position);
            view.camera.quaternion.copy(oldCamera.quaternion);
            view.portal.camera = view.camera;
            for (const material of view.portal.portal_materials) material.setCamera(view.camera);
        }
        this.controls.object = this.scene_left.camera;
        this.controls.update();
    }

    render() {
        this.scene_left.renderer.setAnimationLoop(() => {
            this.controls.update();
            const left = this.scene_left;
            const right = this.scene_right;
            right.camera.position.copy(left.camera.position);
            right.camera.quaternion.copy(left.camera.quaternion);
            right.camera.zoom = left.camera.zoom;
            right.camera.updateProjectionMatrix();
            left.updateUncorrectedUVs();
            renderPortals(left.scene, left.camera, left.renderer);
            left.renderer.render(left.scene, left.camera);
            renderPortals(right.scene, right.camera, right.renderer);
            right.renderer.render(right.scene, right.camera);
        });
    }
}

export { PerspectiveCameraTest };
