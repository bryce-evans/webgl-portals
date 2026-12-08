import * as THREE from 'three';
import {PortalMaterial} from './PortalMaterial.js';

const projection = new THREE.Matrix4();
const visibilityFrustum = new THREE.Frustum();
const normalMatrix = new THREE.Matrix3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const normal = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const cameraPosition = new THREE.Vector3();
const passes = new WeakMap();

function prepareFrustum(camera, frustum) {
  camera.updateWorldMatrix(true, false);
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projection, camera.coordinateSystem);
}

// Like Three's render traversal, parent visibility is inherited but layers are
// tested on the mesh itself: a group's layer does not mask its children.
function isPortalVisible(mesh, camera, frustum = null, material = mesh.material, group = null) {
  for (let object = mesh; object; object = object.parent) {
    if (!object.visible) return false;
  }
  if (!mesh.layers.test(camera.layers)) return false;
  if (!frustum) {
    mesh.updateWorldMatrix(true, false);
    prepareFrustum(camera, visibilityFrustum);
    frustum = visibilityFrustum;
  }
  if (mesh.frustumCulled && !frustum.intersectsObject(mesh)) return false;

  const geometry = mesh.geometry;
  if (Array.isArray(material)) {
    for (const range of geometry.groups) {
      if (material[range.materialIndex] &&
          isPortalVisible(mesh, camera, frustum, material[range.materialIndex], range)) return true;
    }
    return false;
  }
  if (!material || !material.visible) return false;
  const positions = geometry.getAttribute('position');
  if (!positions) return false;
  const indices = geometry.index;
  const start = Math.max(geometry.drawRange.start, group ? group.start : 0);
  const end = Math.min(indices ? indices.count : positions.count,
    geometry.drawRange.start + geometry.drawRange.count,
    group ? group.start + group.count : Infinity);
  if (start + 2 >= end) return false;

  normalMatrix.getNormalMatrix(mesh.matrixWorld);
  cameraPosition.setFromMatrixPosition(camera.matrixWorld);
  if (camera.isOrthographicCamera) camera.getWorldDirection(toCamera).negate();
  for (let index = start; index + 2 < end; index += 3) {
    a.fromBufferAttribute(positions, indices ? indices.getX(index) : index);
    b.fromBufferAttribute(positions, indices ? indices.getX(index + 1) : index + 1);
    c.fromBufferAttribute(positions, indices ? indices.getX(index + 2) : index + 2);
    normal.crossVectors(b.sub(a), c.sub(a)).applyMatrix3(normalMatrix);
    if (!camera.isOrthographicCamera) toCamera.subVectors(cameraPosition, a.applyMatrix4(mesh.matrixWorld));
    const facing = normal.dot(toCamera);
    // OrbitControls leaves tiny floating-point offsets at head-on views. An
    // effectively edge-on triangle has no drawable area and needs no scene draw.
    if (facing * facing <= 1e-20 * normal.lengthSq() * toCamera.lengthSq()) continue;
    if (material.side === THREE.DoubleSide ||
      (material.side === THREE.BackSide ? facing < 0 : facing > 0)) return true;
  }
  return false;
}

const targetProperties = ['width', 'height', 'depth', 'samples', 'depthBuffer',
  'stencilBuffer', 'resolveDepthBuffer', 'resolveStencilBuffer', 'depthTexture', 'scissorTest', 'multiview'];
const textureProperties = ['format', 'type', 'internalFormat', 'colorSpace',
  'minFilter', 'magFilter', 'wrapS', 'wrapT', 'wrapR', 'generateMipmaps', 'anisotropy',
  'mapping', 'flipY', 'premultiplyAlpha', 'unpackAlignment'];

function compatibleTargets(left, right) {
  if (left === right) return true;
  if (left.constructor !== right.constructor) return false;
  for (const key of targetProperties) {
    if (left[key] !== right[key]) return false;
  }
  if (!left.viewport.equals(right.viewport) || !left.scissor.equals(right.scissor)) return false;
  const leftTextures = left.textures;
  const rightTextures = right.textures;
  const count = leftTextures ? leftTextures.length : 1;
  if (count !== (rightTextures ? rightTextures.length : 1)) return false;
  for (let index = 0; index < count; index++) {
    const leftTexture = leftTextures ? leftTextures[index] : left.texture;
    const rightTexture = rightTextures ? rightTextures[index] : right.texture;
    for (const key of textureProperties) {
      if (leftTexture[key] !== rightTexture[key]) return false;
    }
  }
  return true;
}

function getFrame(pass, depth, scene, camera) {
  let frame = pass.frames[depth];
  if (!frame) {
    frame = {frustum: new THREE.Frustum(), blocked: [], scene: null, camera: null};
    pass.frames[depth] = frame;
  }
  frame.scene = scene;
  frame.camera = camera;
  frame.blocked.length = 0;
  if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
  prepareFrustum(camera, frame.frustum);
  return frame;
}

function prepareMaterial(mesh, material, group, frame, pass, renderer, depth) {
  if (!(material instanceof PortalMaterial) ||
      !isPortalVisible(mesh, frame.camera, frame.frustum, material, group)) return;

  let entry = null;
  for (let index = 0; index < pass.count; index++) {
    const candidate = pass.entries[index];
    if (candidate.scene !== material.scene || candidate.camera !== material.camera) continue;
    // A recursive scene/camera dependency is cut at this portal surface. Hide it
    // only during the enclosing offscreen draw, never sample an active target.
    if (candidate.active) {
      frame.blocked.push(material);
      return;
    }
    if (compatibleTargets(candidate.target, material.buffer_texture)) entry = candidate;
  }

  if (!entry) {
    entry = pass.entries[pass.count];
    if (!entry) {
      entry = {scene: null, camera: null, target: null, active: false};
      pass.entries[pass.count] = entry;
    }
    pass.count++;
    entry.scene = material.scene;
    entry.camera = material.camera;
    entry.target = material.buffer_texture;
    entry.active = true;
    const inner = getFrame(pass, depth + 1, entry.scene, entry.camera);
    try {
      visit(entry.scene, inner, pass, renderer, depth + 1);
      for (const blocked of inner.blocked) blocked.visible = false;
      renderer.setRenderTarget(entry.target);
      renderer.render(entry.scene, entry.camera);
    } finally {
      for (const blocked of inner.blocked) blocked.visible = true;
      entry.active = false;
    }
  }
  material.map = entry.target.texture;
  if (mesh.show_debug_uvs && mesh.updateDebug) mesh.updateDebug(renderer, entry.target, frame.camera);
}

function visit(object, frame, pass, renderer, depth) {
  if (!object.visible) return;
  if (object.isMesh && object.layers.test(frame.camera.layers)) {
    const material = object.material;
    if (Array.isArray(material)) {
      for (const group of object.geometry.groups) {
        prepareMaterial(object, material[group.materialIndex], group, frame, pass, renderer, depth);
      }
    } else {
      prepareMaterial(object, material, null, frame, pass, renderer, depth);
    }
  }
  for (const child of object.children) visit(child, frame, pass, renderer, depth);
}

/** Prepare visible portal views once, before the caller's outer scene render. */
function renderPortals(scene, camera, renderer) {
  let pass = passes.get(renderer);
  if (!pass) {
    pass = {entries: [], frames: [], count: 0, active: false};
    passes.set(renderer, pass);
  }
  if (pass.active) throw new Error('renderPortals must be called outside Three render callbacks');
  const target = renderer.getRenderTarget();
  const cubeFace = renderer.getActiveCubeFace();
  const mipLevel = renderer.getActiveMipmapLevel();
  pass.active = true;
  try {
    const frame = getFrame(pass, 0, scene, camera);
    visit(scene, frame, pass, renderer, 0);
  } finally {
    try {
      renderer.setRenderTarget(target, cubeFace, mipLevel);
    } finally {
      for (let index = 0; index < pass.count; index++) {
        const entry = pass.entries[index];
        entry.scene = entry.camera = entry.target = null;
        entry.active = false;
      }
      for (const frame of pass.frames) {
        frame.scene = frame.camera = null;
        frame.blocked.length = 0;
      }
      // Keep scratch storage, not scenes or an unbounded history of old views.
      if (pass.entries.length > 128) pass.entries.length = 128;
      if (pass.frames.length > 64) pass.frames.length = 64;
      pass.count = 0;
      pass.active = false;
    }
  }
}

export {renderPortals, isPortalVisible};
