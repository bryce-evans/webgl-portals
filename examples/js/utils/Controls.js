import * as THREE from 'three';
import { OrbitControls } from '../../../modules/three.js/examples/jsm/controls/OrbitControls.js';
import { PortalMesh } from '../../../src/PortalMesh.js';

class Controls {
    constructor(camera, renderer) {
        this.orbit_controls = new OrbitControls(camera, renderer.domElement);
        this.orbit_controls.enableDamping = true;
        this.renderer = renderer;
        this.camera = camera;
        this.show_debug_uvs = false;
        this.frozen = false;
    }

    update(scene) {
        this.orbit_controls.update();
        if (scene && this.debugVisible !== this.show_debug_uvs) {
            scene.traverse(object => {
                if (object instanceof PortalMesh) object.renderDebugUVs(this.show_debug_uvs);
            });
            this.debugVisible = this.show_debug_uvs;
        }
    }

    addListeners() {
        const camera = this.camera;
        const viewHeight = camera.isOrthographicCamera ? camera.top - camera.bottom : 0;
        window.addEventListener('resize', () => {
            const aspect = window.innerWidth / window.innerHeight;
            if (camera.isOrthographicCamera) {
                camera.left = -viewHeight * aspect / 2;
                camera.right = viewHeight * aspect / 2;
            } else {
                camera.aspect = aspect;
            }
            camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
        const showDebug = show => {
            this.show_debug_uvs = show;
            const panel = document.getElementById('debug_uvs');
            if (panel) panel.style.display = show ? 'flex' : 'none';
        };
        window.addEventListener('keydown', event => {
            if (event.code === 'Space') {
                event.preventDefault();
                showDebug(true);
            } else if (event.code === 'KeyF' && !event.repeat) {
                this.frozen = !this.frozen;
            }
        });
        window.addEventListener('keyup', event => {
            if (event.code === 'Space') showDebug(false);
        });
        window.addEventListener('blur', () => showDebug(false));
    }
}

// These screen-projected portals retain screen coordinates across views. Recast
// through each material's camera, not the outer camera or the geometry's UVs.
class ObjectPicker {
    constructor(domElement) {
        this.domElement = domElement;
        this.raycaster = new THREE.Raycaster();
        this.pickPosition = new THREE.Vector2(-100000, -100000);
        this.pickedObject = null;
        this.pickedObjectSavedColor = 0;
        this.pointer = null;
        this.touch = false;
        this.clicked = false;
        this.visited = new Set();
        domElement.addEventListener('pointerdown', event => {
            if (!event.isPrimary) {
                if (this.pointer) this.pointer.cancelled = true;
                return;
            }
            this.touch = event.pointerType === 'touch';
            this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY,
                cancelled: event.button !== 0 };
            this.setPickPosition(event);
        });
        domElement.addEventListener('pointermove', event => {
            if (!event.isPrimary) return;
            this.setPickPosition(event);
            if (this.pointer && Math.hypot(event.clientX - this.pointer.x,
                event.clientY - this.pointer.y) > 5) this.pointer.cancelled = true;
        });
        domElement.addEventListener('pointerup', event => {
            if (!this.pointer || this.pointer.id !== event.pointerId) return;
            this.clicked = !this.pointer.cancelled && Math.hypot(event.clientX - this.pointer.x,
                event.clientY - this.pointer.y) <= 5;
            this.setPickPosition(event);
            this.pointer = null;
            if (this.touch && !this.clicked) this.clearPickPosition();
        });
        const cancel = () => {
            this.pointer = null;
            this.clicked = false;
            this.clearPickPosition();
        };
        domElement.addEventListener('pointercancel', cancel);
        domElement.addEventListener('lostpointercapture', () => {
            if (this.pointer) cancel();
        });
        domElement.addEventListener('pointerleave', () => {
            if (this.pointer) this.pointer.cancelled = true;
            this.clearPickPosition();
        });
        window.addEventListener('blur', cancel);
    }

    setPickPosition(event) {
        const rect = this.domElement.getBoundingClientRect();
        this.pickPosition.set((event.clientX - rect.left) / rect.width * 2 - 1,
            1 - (event.clientY - rect.top) / rect.height * 2);
    }

    clearPickPosition() {
        this.pickPosition.set(-100000, -100000);
    }

    pick(scene, camera, time = 0) {
        const previous = this.pickedObject;
        if (previous && !previous.clicked && previous.material.emissive) {
            previous.material.emissive.setHex(this.pickedObjectSavedColor);
        }
        this.pickedObject = null;
        this.visited.clear();
        while (scene && !this.visited.has(scene)) {
            this.visited.add(scene);
            scene.updateMatrixWorld();
            camera.updateWorldMatrix(true, false);
            this.raycaster.setFromCamera(this.pickPosition, camera);
            const hit = this.raycaster.intersectObjects(scene.children).find(({ object }) => {
                for (let parent = object; parent; parent = parent.parent) {
                    if (!parent.visible) return false;
                }
                return object.material && object.material.visible;
            });
            if (!hit) break;
            const object = hit.object;
            if (object instanceof PortalMesh) {
                scene = object.material.scene;
                camera = object.material.camera;
            } else {
                if (object.material.emissive) this.pickedObject = object;
                break;
            }
        }
        const picked = this.pickedObject;
        if (picked) {
            this.pickedObjectSavedColor = picked.material.emissive.getHex();
            if (this.clicked) {
                picked.clicked = true;
                picked.material.emissive.setHex(0xffffff);
            } else if (!picked.clicked && !this.pointer && !this.touch) {
                picked.material.emissive.setHex(0xff0000 + (Math.round((Math.cos(time * 2000) + 1) * 127.5) << 8));
            }
        }
        this.clicked = false;
        if (this.touch && !this.pointer) this.clearPickPosition();
    }
}

export { Controls, ObjectPicker };
