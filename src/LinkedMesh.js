import {PortalMesh} from './PortalMesh.js';

// Linked surfaces use the same explicit texture preparation and debug tools as
// portal meshes, but are not traversable portals for picking/teleportation.
class LinkedMesh extends PortalMesh {
  isPortal() {
    return false;
  }
}

export {LinkedMesh};
