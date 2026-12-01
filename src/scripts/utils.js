'use strict';

// Pure helpers attached to window.SXR by vars.js. Kept free of module-level
// side effects so the test double can reuse the real implementations.

const DISABLED_OPACITY = 0.4;

// Clamp a value to [0, 1]; non-numeric input becomes 0.
const clamp01 = function (value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : 0;
};

// True when a widget component is disabled, either through the common
// `disabled` property or the legacy `active="false"` (toggle / radio).
const isDisabled = function (component) {
    const data = component && component.data;
    if (!data) { return false; }
    return data.disabled === true || data.active === false;
};

// Dim (or restore) every mesh material under an element so a disabled widget
// reads as inactive. Original opacity/transparency are remembered on the
// material so re-enabling restores them exactly. Safe to call repeatedly.
const applyDisabledVisuals = function (el, disabled) {
    if (!el) { return; }
    if (el.setAttribute) { el.setAttribute('aria-disabled', String(Boolean(disabled))); }
    const root = el.object3D;
    if (!root || typeof root.traverse !== 'function') { return; }
    root.traverse(function (node) {
        if (!node.material) { return; }
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        materials.forEach(function (material) {
            const userData = material.userData || (material.userData = {});
            if (disabled) {
                if (userData.sxrDimmed) {
                    // A-Frame may have reset opacity on a material update; re-dim
                    if (material.opacity === userData.sxrOpacity) {
                        material.opacity = userData.sxrOpacity * DISABLED_OPACITY;
                    }
                    return;
                }
                userData.sxrDimmed = true;
                userData.sxrOpacity = material.opacity;
                userData.sxrTransparent = material.transparent;
                userData.sxrAlphaTest = material.alphaTest;
                material.transparent = true;
                material.opacity = material.opacity * DISABLED_OPACITY;
                // alphaTest discards texels whose final alpha falls below it;
                // scale it with the opacity so dimming never makes an
                // alpha-tested surface vanish
                if (material.alphaTest > 0) {
                    material.alphaTest = material.alphaTest * DISABLED_OPACITY;
                }
                material.needsUpdate = true;
            } else if (userData.sxrDimmed) {
                material.opacity = userData.sxrOpacity;
                material.transparent = userData.sxrTransparent;
                if (userData.sxrAlphaTest !== undefined) { material.alphaTest = userData.sxrAlphaTest; }
                delete userData.sxrDimmed;
                delete userData.sxrOpacity;
                delete userData.sxrTransparent;
                delete userData.sxrAlphaTest;
                material.needsUpdate = true;
            }
        });
    });
};

// Find every element under `root` (default: the whole document) that has
// the named component initialized. Works for primitives (a-sxr-radio) and
// plain entities (<a-entity sxr-radio>) alike: primitives do not reflect
// their default components as DOM attributes, so attribute selectors miss
// them.
const findComponentElements = function (root, componentName) {
    const scope = root || document;
    if (!scope.querySelectorAll) { return []; }
    return Array.prototype.filter.call(scope.querySelectorAll('*'), function (node) {
        return Boolean(node.components && node.components[componentName]);
    });
};

// Resolve where a cursor's ray currently crosses the plane of `el` (its
// local XY plane), in world space. Falling back to the raycaster's own
// intersection keeps working with raycasters that expose no ray. Dragging
// uses the plane so the value keeps tracking when the pointer slides past
// the widget's edges.
const getCursorPlanePoint = function (cursorEl, el, target) {
    const raycasterComponent = cursorEl && cursorEl.components && cursorEl.components.raycaster;
    if (!raycasterComponent) { return null; }
    const THREE = AFRAME.THREE;
    const ray = raycasterComponent.raycaster && raycasterComponent.raycaster.ray;
    if (ray && THREE && THREE.Plane && el.object3D && el.object3D.matrixWorld) {
        const cache = getCursorPlanePoint._cache || (getCursorPlanePoint._cache = {
            plane: new THREE.Plane(),
            normal: new THREE.Vector3(),
            origin: new THREE.Vector3(),
            quaternion: new THREE.Quaternion(),
        });
        el.object3D.updateMatrixWorld();
        el.object3D.getWorldQuaternion(cache.quaternion);
        el.object3D.getWorldPosition(cache.origin);
        cache.normal.set(0, 0, 1).applyQuaternion(cache.quaternion);
        cache.plane.setFromNormalAndCoplanarPoint(cache.normal, cache.origin);
        const point = target || new THREE.Vector3();
        if (ray.intersectPlane(cache.plane, point)) { return point; }
    }
    const intersection = raycasterComponent.getIntersection
        ? raycasterComponent.getIntersection(el)
        : null;
    return intersection ? intersection.point : null;
};

// Map a 0..1 slider position onto [min, max], snapped to `step` when > 0.
// Returns {percent, value} with percent re-derived from the snapped value.
const resolveRangeValue = function (percent, min, max, step) {
    const low = Number.isFinite(Number(min)) ? Number(min) : 0;
    const high = Number.isFinite(Number(max)) ? Number(max) : 1;
    const span = high - low;
    let p = clamp01(percent);
    if (span === 0) { return {percent: p, value: low}; }
    let value = low + p * span;
    const increment = Math.abs(Number(step) || 0);
    if (increment > 0) {
        value = low + Math.round((value - low) / increment) * increment;
        // keep inside the range and strip float noise (0.1 + 0.2 ...)
        value = Math.min(Math.max(value, Math.min(low, high)), Math.max(low, high));
        const decimals = (String(increment).split('.')[1] || '').length;
        value = Number(value.toFixed(Math.min(10, decimals + 2)));
        p = clamp01((value - low) / span);
    }
    return {percent: p, value: value};
};

// Apply the component's disabled state to its element now, and again on the
// next couple of frames while disabled: child entities create their meshes
// and materials asynchronously, so a single pass at init would miss them.
const syncDisabledVisuals = function (component) {
    if (!component || !component.el) { return; }
    const el = component.el;
    applyDisabledVisuals(el, isDisabled(component));
    if (typeof requestAnimationFrame !== 'function') { return; }
    if (component._sxrDisabledRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(component._sxrDisabledRaf);
    }
    component._sxrDisabledRaf = null;
    if (!isDisabled(component)) { return; }
    let frames = 2;
    const reapply = function () {
        component._sxrDisabledRaf = null;
        if (!component.el || !isDisabled(component)) { return; }
        applyDisabledVisuals(el, true);
        frames -= 1;
        if (frames > 0) { component._sxrDisabledRaf = requestAnimationFrame(reapply); }
    };
    component._sxrDisabledRaf = requestAnimationFrame(reapply);
};

// Cancel any pending re-application (call from remove()).
const cancelDisabledVisuals = function (component) {
    if (component && component._sxrDisabledRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(component._sxrDisabledRaf);
    }
    if (component) { component._sxrDisabledRaf = null; }
};

module.exports = {
    DISABLED_OPACITY,
    clamp01,
    isDisabled,
    applyDisabledVisuals,
    syncDisabledVisuals,
    cancelDisabledVisuals,
    findComponentElements,
    getCursorPlanePoint,
    resolveRangeValue,
};
