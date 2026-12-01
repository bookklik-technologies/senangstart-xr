/*
 * Shared helpers for the documentation demo scenes.
 *
 * - Frames the camera on the `#stage` entity: the camera looks straight at the
 *   stage's bounding box and backs off until it fits the iframe (minus the
 *   hint bar), re-fitting on resize and after layout changes.
 * - Uses the mouse (or touch) as the pointer, so clicking, hovering and
 *   dragging work like a VR laser without a gaze cursor in the middle of the
 *   view or an accidental fuse click.
 *
 * Usage: <a-scene sxr-demo-kit> ... <a-entity id="stage"> ... </a-entity>
 */
(function () {
  'use strict';

  AFRAME.registerComponent('sxr-demo-kit', {
    schema: {
      stage: {type: 'selector', default: '#stage'},
      padding: {type: 'number', default: 0.12},
      hintHeight: {type: 'number', default: 30},
    },
    init: function () {
      const scene = this.el;
      scene.setAttribute('vr-mode-ui', 'enabled: false');
      scene.setAttribute('xr-mode-ui', 'enabled: false');
      scene.setAttribute('loading-screen', 'enabled: false');

      const camera = document.createElement('a-entity');
      camera.setAttribute('camera', 'active: true');
      camera.setAttribute('look-controls', 'enabled: false');
      camera.setAttribute('wasd-controls', 'enabled: false');
      camera.setAttribute('position', '0 0 5');
      scene.appendChild(camera);
      this.camera = camera;

      const pointer = document.createElement('a-entity');
      pointer.setAttribute('cursor', 'rayOrigin: mouse');
      pointer.setAttribute('raycaster', 'objects: [sxr-interactable]; far: 100');
      scene.appendChild(pointer);

      this.box = new AFRAME.THREE.Box3();
      this.size = new AFRAME.THREE.Vector3();
      this.center = new AFRAME.THREE.Vector3();
      this.fit = this.fit.bind(this);
      window.addEventListener('resize', this.fit);
      // layouts settle asynchronously (fonts, relayout debounce): re-fit a
      // few times after load, then whenever the stage content changes
      const settle = () => [50, 300, 800, 1600].forEach((ms) => setTimeout(this.fit, ms));
      if (scene.hasLoaded) { settle(); } else { scene.addEventListener('loaded', settle); }
      this._observer = new MutationObserver(() => setTimeout(this.fit, 120));
      if (this.data.stage) { this._observer.observe(this.data.stage, {childList: true, subtree: true}); }
    },
    fit: function () {
      const stage = this.data.stage;
      if (!stage || !stage.object3D) { return; }
      stage.object3D.updateMatrixWorld(true);
      this.box.setFromObject(stage.object3D);
      if (this.box.isEmpty()) { return; }
      this.box.getSize(this.size);
      this.box.getCenter(this.center);
      const width = this.size.x + this.data.padding * 2;
      const height = this.size.y + this.data.padding * 2;
      // the canvas fills the iframe; the hint bar overlays its bottom, so the
      // content must fit the visible band above it
      const fullHeight = Math.max(1, window.innerHeight);
      const visible = Math.max(0.2, (fullHeight - this.data.hintHeight) / fullHeight);
      const aspect = Math.max(0.3, window.innerWidth / fullHeight);
      const tan = Math.tan((this.camera.getAttribute('camera').fov || 80) * Math.PI / 360);
      const distance = Math.max(height / 2 / (tan * visible), width / 2 / (tan * aspect));
      // aim below the content centre so it sits in the middle of the band
      const shift = (1 - visible) * tan * distance;
      this.camera.object3D.position.set(this.center.x, this.center.y - shift, this.box.max.z + distance);
    },
    remove: function () {
      window.removeEventListener('resize', this.fit);
      if (this._observer) { this._observer.disconnect(); }
    },
  });
})();
