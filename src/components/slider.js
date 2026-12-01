'use strict';

AFRAME.registerComponent('sxr-slider', {
    dependencies: ['sxr-item', 'sxr-interactable'],
    schema: {
        activeColor: {type: 'string', default: SXR.colors.primary},
        backgroundColor: {type: 'string', default: SXR.colors.onSurface},
        borderColor: {type: 'string', default: SXR.colors.neutral},
        disabled: {type: 'boolean', default: false},
        handleColor: {type: 'string', default: SXR.colors.onSurface},
        handleInnerDepth: {type: 'number', default: 0.02 },
        handleInnerRadius: {type: 'number', default: 0.13 },
        handleOuterDepth: {type: 'number', default: 0.04 },
        handleOuterRadius: {type: 'number', default: 0.17 },
        hoverColor: {type: 'string', default: SXR.colors.secondary},
        keyboardStep: {type: 'number', default: 0.05 },
        leftRightPadding: {type: 'number', default: 0.25 },
        max: {type: 'number', default: 1 },
        min: {type: 'number', default: 0 },
        percent: {type: 'number', default: 0.5 },
        sliderBarHeight: {type: 'number', default: 0.05 },
        sliderBarDepth: {type: 'number', default: 0.03 },
        step: {type: 'number', default: 0 },
        topBottomPadding: {type: 'number', default: 0.125 },
    },
    init: function() {

        const data = this.data;
        const el = this.el;
        const component = this;
        const guiItem = SXR.getItem(el);
        this.guiItem = guiItem;
        const sliderWidth = Math.max(0.001, guiItem.width - data.leftRightPadding*2.0);
        this.sliderWidth = sliderWidth;
        // reusable vectors: the incoming intersection point must never be
        // mutated (worldToLocal transforms in place), and rotated/scaled
        // parents need a fresh world matrix
        const localPoint = new AFRAME.THREE.Vector3();
        const toLocal = function (point) {
            localPoint.copy(point);
            if (el.object3D && el.object3D.updateMatrixWorld) {
                el.object3D.updateMatrixWorld();
            }
            return el.object3D.worldToLocal(localPoint);
        };
        this._toLocal = toLocal;
        this._localPoint = localPoint;
        this._dragPoint = new AFRAME.THREE.Vector3();

        el.setAttribute('geometry', `primitive: plane; height: ${guiItem.height}; width: ${guiItem.width};`);
        el.setAttribute('material', `shader: flat; opacity: 1;  color: ${data.backgroundColor}; side:front;`);

        const sliderActiveBar = document.createElement("a-entity");
        sliderActiveBar.setAttribute('material', `shader: flat; opacity: 1; side:double; color: ${data.activeColor};`);
        el.appendChild(sliderActiveBar);
        this.sliderActiveBar = sliderActiveBar;

        const sliderBar = document.createElement("a-entity");
        sliderBar.setAttribute('material', `shader: flat; opacity: 1; side:double; color: ${data.borderColor};`);
        el.appendChild(sliderBar);
        this.sliderBar = sliderBar;

        const handleContainer = document.createElement("a-entity");
        this.handleContainer = handleContainer;
        handleContainer.setAttribute('geometry', `primitive: cylinder; radius: ${data.handleOuterRadius}; height: ${data.handleOuterDepth};`);
        handleContainer.setAttribute('material', `shader: flat; opacity: 1; side:double; color: ${data.borderColor};`);
        handleContainer.setAttribute('rotation', '90 0 0');
        el.appendChild(handleContainer);

        const handle = document.createElement("a-entity");
        this.handle = handle;
        handle.setAttribute('geometry', `primitive: cylinder; radius: ${data.handleInnerRadius}; height: ${data.handleInnerDepth};`);
        handle.setAttribute('material', `shader: flat; opacity: 1; side:double; color: ${data.handleColor};`);
        handle.setAttribute('position', `0 ${data.handleInnerDepth} 0`);
        handleContainer.appendChild(handle);

        // render the bars/handle for a percent (clamped); no events
        const updateSlider = function(percent) {
            const sliderWidth = component.sliderWidth;
            data.percent = SXR.clamp01(percent);
            const activeWidth = data.percent * sliderWidth;
            const inactiveWidth = sliderWidth - activeWidth;
            const leftEdge = -sliderWidth / 2;
            const handleX = leftEdge + activeWidth;

            sliderActiveBar.setAttribute('geometry', `primitive: box; width: ${activeWidth}; height: ${data.sliderBarHeight}; depth: ${data.sliderBarDepth};`);
            sliderActiveBar.setAttribute('position', `${leftEdge + activeWidth / 2} 0 ${data.sliderBarDepth - 0.01}`);
            sliderBar.setAttribute('geometry', `primitive: box; width: ${inactiveWidth}; height: ${data.sliderBarHeight}; depth: ${data.sliderBarDepth};`);
            sliderBar.setAttribute('position', `${handleX + inactiveWidth / 2} 0 ${data.sliderBarDepth - 0.01}`);
            handleContainer.setAttribute('position', `${handleX} 0 ${data.handleOuterDepth - 0.01}`);
            component._syncAria();
        };
        this._updateSlider = updateSlider;

        // user-driven value change: snap to step, persist through the
        // component data (so later setAttribute calls compare against the
        // real value), emit `input`, and `change` once the value is committed
        const setPercent = function (rawPercent, source, commit) {
            const resolved = SXR.resolveRangeValue(rawPercent, data.min, data.max, data.step);
            const changed = resolved.percent !== data.percent;
            if (changed) {
                component._internalUpdate = true;
                el.setAttribute('sxr-slider', 'percent', resolved.percent);
                component._internalUpdate = false;
                // setAttribute is synchronous in A-Frame; render directly when
                // the update cycle did not run (e.g. before the entity loaded)
                if (data.percent !== resolved.percent) { updateSlider(resolved.percent); }
                el.emit('input', {percent: data.percent, value: component.getValue(), source: source});
            }
            if (commit) { commitValue(source); }
        };
        const commitValue = function (source) {
            if (component._committedPercent === data.percent) { return; }
            component._committedPercent = data.percent;
            el.emit('change', {percent: data.percent, value: component.getValue(), source: source});
        };
        this._setPercent = setPercent;
        this._commitValue = commitValue;

        const percentFromPoint = function (point) {
            const localCoordinates = toLocal(point);
            const sliderBarWidth = component.sliderWidth || sliderWidth;
            return (localCoordinates.x + (sliderBarWidth / 2)) / sliderBarWidth;
        };
        this._percentFromPoint = percentFromPoint;

        updateSlider(SXR.resolveRangeValue(data.percent, data.min, data.max, data.step).percent);
        this._committedPercent = data.percent;

        this._onMouseEnter = function () {
            if (SXR.isDisabled(component)) { return; }
            handle.setAttribute('material', 'color', data.hoverColor);
        };
        el.addEventListener('mouseenter', this._onMouseEnter);

        this._onMouseLeave = function () {
            handle.setAttribute('material', 'color', data.handleColor);
        };
        el.addEventListener('mouseleave', this._onMouseLeave);

        // drag: a cursor press starts tracking the pointer every frame until
        // the cursor (or the window) reports the release
        this._onMouseDown = function (evt) {
            if (SXR.isDisabled(component)) { return; }
            const detail = evt && evt.detail;
            if (!detail || !detail.cursorEl || !detail.intersection) { return; }
            component._endDrag(false);
            component._dragCursor = detail.cursorEl;
            detail.cursorEl.addEventListener('mouseup', component._onDragEnd);
            window.addEventListener('pointerup', component._onDragEnd);
            window.addEventListener('touchend', component._onDragEnd);
            setPercent(percentFromPoint(detail.intersection.point), 'pointer', false);
        };
        el.addEventListener('mousedown', this._onMouseDown);
        this._onDragEnd = function () { component._endDrag(true); };

        this._onClick = function (evt) {
            // keyboard-activated clicks (sxr-interactable) carry no intersection detail
            if (!evt.detail || !evt.detail.intersection) { return; }
            if (SXR.isDisabled(component)) { return; }
            setPercent(percentFromPoint(evt.detail.intersection.point), 'pointer', true);
            const guiInteractable = el.getAttribute("sxr-interactable");
            const clickActionFunction = SXR.getActionFunction(guiInteractable && guiInteractable.clickAction);
            if (clickActionFunction) clickActionFunction(evt, data.percent);
        };

        el.addEventListener('click', this._onClick);

        // focused keyboard operation: arrows step the value, Home/End jump to
        // the extremes. The action callback keeps the click signature
        // (event, percent).
        this._onKeyUp = function (event) {
            if (event.isComposing || event.keyCode === 229 || event.repeat) { return; }
            if (SXR.isDisabled(component)) { return; }
            const span = data.max - data.min;
            // with a step set, arrows move exactly one step
            const keyStep = data.step > 0 && span !== 0 ? data.step / Math.abs(span) : data.keyboardStep;
            let percent = null;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                percent = data.percent - keyStep;
            } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                percent = data.percent + keyStep;
            } else if (event.key === 'Home') {
                percent = 0;
            } else if (event.key === 'End') {
                percent = 1;
            }
            if (percent === null) { return; }
            if (event.preventDefault) { event.preventDefault(); }
            setPercent(percent, 'keyboard', true);
            const guiInteractable = el.getAttribute("sxr-interactable");
            const clickActionFunction = SXR.getActionFunction(guiInteractable && guiInteractable.clickAction);
            if (clickActionFunction) clickActionFunction(event, data.percent);
        };
        el.addEventListener('keyup', this._onKeyUp);

        // live sxr-item updates (dimensions) rebuild the geometry
        this._onItemChanged = SXR.watchGuiItem(el, function () {
            component._rebuild();
        });

        //WAI ARIA Support
        el.setAttribute('role', 'slider');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-orientation', 'horizontal');
        this._syncAria();
        if (data.disabled) { SXR.syncDisabledVisuals(this); }

    },
    // value in the [min, max] range for the current percent
    getValue: function () {
        const data = this.data;
        return SXR.resolveRangeValue(data.percent, data.min, data.max, data.step).value;
    },
    // set the slider by range value (programmatic: emits no events)
    setValue: function (value) {
        const data = this.data;
        const span = data.max - data.min;
        const percent = span === 0 ? 0 : (Number(value) - data.min) / span;
        this.el.setAttribute('sxr-slider', 'percent', SXR.resolveRangeValue(percent, data.min, data.max, data.step).percent);
    },
    _syncAria: function () {
        const el = this.el;
        const data = this.data;
        const low = Math.min(data.min, data.max);
        const high = Math.max(data.min, data.max);
        el.setAttribute('aria-valuemin', `${low}`);
        el.setAttribute('aria-valuemax', `${high}`);
        // with the default 0..1 range the value equals the percent
        el.setAttribute('aria-valuenow', `${data.min === 0 && data.max === 1 && !(data.step > 0) ? data.percent : this.getValue()}`);
    },
    tick: function () {
        if (!this._dragCursor) { return; }
        const point = SXR.getCursorPlanePoint(this._dragCursor, this.el, this._dragPoint);
        if (!point) { return; }
        this._setPercent(this._percentFromPoint(point), 'pointer', false);
    },
    _endDrag: function (commit) {
        const cursorEl = this._dragCursor;
        if (!cursorEl) { return; }
        this._dragCursor = null;
        cursorEl.removeEventListener('mouseup', this._onDragEnd);
        window.removeEventListener('pointerup', this._onDragEnd);
        window.removeEventListener('touchend', this._onDragEnd);
        if (commit && this._commitValue) { this._commitValue('pointer'); }
    },
    _rebuild: function () {
        const el = this.el;
        this.guiItem = SXR.getItem(el);
        const guiItem = this.guiItem;

        const data = this.data;
        this.sliderWidth = Math.max(0.001, guiItem.width - data.leftRightPadding*2.0);
        el.setAttribute('geometry', `primitive: plane; height: ${guiItem.height}; width: ${guiItem.width};`);
        el.setAttribute('material', 'color', data.backgroundColor);
        this.sliderActiveBar.setAttribute('material', 'color', data.activeColor);
        this.sliderBar.setAttribute('material', 'color', data.borderColor);
        this.handleContainer.setAttribute('material', 'color', data.borderColor);
        this.handleContainer.setAttribute('geometry', {primitive: 'cylinder', radius: data.handleOuterRadius, height: data.handleOuterDepth});
        this.handle.setAttribute('material', 'color', data.handleColor);
        this.handle.setAttribute('geometry', {primitive: 'cylinder', radius: data.handleInnerRadius, height: data.handleInnerDepth});
        this.handle.setAttribute('position', `0 ${data.handleInnerDepth} 0`);
        if (this._updateSlider) { this._updateSlider(data.percent); }
        SXR.syncDisabledVisuals(this);
    },
    update: function (oldData) {
        const data = this.data;
        if (this.sliderActiveBar && oldData && Object.keys(data).some(key => key !== 'percent' && data[key] !== oldData[key])) {
            this._rebuild();
        }
        // `percent` is live: setAttribute after init moves the handle
        if (this._updateSlider && oldData && oldData.percent !== undefined && oldData.percent !== data.percent) {
            this._updateSlider(data.percent);
            // programmatic changes become the new committed baseline
            if (!this._internalUpdate) { this._committedPercent = data.percent; }
        }
        if (oldData && oldData.disabled !== undefined && oldData.disabled !== data.disabled) {
            if (data.disabled) { this._endDrag(false); }
            SXR.syncDisabledVisuals(this);
        }
    },
    remove: function () {
        const el = this.el;
        this._endDrag(false);
        SXR.cancelDisabledVisuals(this);
        el.removeEventListener('mouseenter', this._onMouseEnter);
        el.removeEventListener('mouseleave', this._onMouseLeave);
        el.removeEventListener('mousedown', this._onMouseDown);
        el.removeEventListener('click', this._onClick);
        el.removeEventListener('keyup', this._onKeyUp);
        el.removeEventListener('componentchanged', this._onItemChanged);
        if (this.sliderActiveBar) { SXR.removeEntity(this.sliderActiveBar); }
        if (this.sliderBar) { SXR.removeEntity(this.sliderBar); }
        if (this.handleContainer) { SXR.removeEntity(this.handleContainer); }
        this.handleContainer = null;
        this.handle = null;
        this.sliderActiveBar = null;
        this.sliderBar = null;
    },
});

AFRAME.registerPrimitive( 'a-sxr-slider', {
    defaultComponents: {
        'sxr-interactable': { },
        'sxr-item': { type: 'slider' },
        'sxr-slider': { }
    },
    mappings: {
        'active-color': 'sxr-slider.activeColor',
        'background-color': 'sxr-slider.backgroundColor',
        'border-color': 'sxr-slider.borderColor',
        'disabled': 'sxr-slider.disabled',
        'handle-color': 'sxr-slider.handleColor',
        'handle-inner-depth': 'sxr-slider.handleInnerDepth',
        'handle-inner-radius': 'sxr-slider.handleInnerRadius',
        'handle-outer-depth': 'sxr-slider.handleOuterDepth',
        'handle-outer-radius': 'sxr-slider.handleOuterRadius',
        'height': 'sxr-item.height',
        'hover-color': 'sxr-slider.hoverColor',
        'keyboard-step': 'sxr-slider.keyboardStep',
        'key-code': 'sxr-interactable.keyCode',
        'key': 'sxr-interactable.key',
        'left-right-padding': 'sxr-slider.leftRightPadding',
        'margin': 'sxr-item.margin',
        'max': 'sxr-slider.max',
        'min': 'sxr-slider.min',
        'onclick': 'sxr-interactable.clickAction',
        'onhover': 'sxr-interactable.hoverAction',
        'percent': 'sxr-slider.percent',
        'slider-bar-depth': 'sxr-slider.sliderBarDepth',
        'slider-bar-height': 'sxr-slider.sliderBarHeight',
        'step': 'sxr-slider.step',
        'top-bottom-padding': 'sxr-slider.topBottomPadding',
        'width': 'sxr-item.width',
    }
});
