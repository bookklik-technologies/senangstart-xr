'use strict';

// A labelled checkbox: a rounded box that fills with the active color and
// shows a check mark when checked. Mirrors the toggle API (checked, value,
// disabled, change events) with WAI-ARIA role="checkbox", and supports the
// `indeterminate` (mixed) state used by "select all" style parents.
AFRAME.registerComponent('sxr-checkbox', {
    dependencies: ['sxr-item', 'sxr-interactable'],
    schema: {
        on: {default: 'click'},
        value: {type: 'string', default: ''},
        checked: {type: 'boolean', default: false},
        indeterminate: {type: 'boolean', default: false},
        disabled: {type: 'boolean', default: false},
        fontSize: {type: 'number', default: 0.2},
        fontFamily: {type: 'string', default: SXR.fonts.default},
        fontColor: {type: 'string', default: SXR.colors.background},
        borderColor: {type: 'string', default: SXR.colors.border},
        backgroundColor: {type: 'string', default: SXR.colors.onSurface},
        hoverColor: {type: 'string', default: SXR.colors.secondary},
        activeColor: {type: 'string', default: SXR.colors.primary},
        handleColor: {type: 'string', default: SXR.colors.onSurface},
    },
    init: function () {
        const data = this.data;
        const el = this.el;
        const component = this;
        this.guiItem = SXR.getItem(el);

        this._buildGeometry();
        this.setText(data.value);

        this._onMouseEnter = function () {
            if (SXR.isDisabled(component) || !component.box) { return; }
            component.box.setAttribute('rounded', 'color', data.hoverColor);
        };
        el.addEventListener('mouseenter', this._onMouseEnter);
        this._onMouseLeave = function () {
            if (!component.box) { return; }
            component.box.setAttribute('rounded', 'color', component._restingBoxColor());
        };
        el.addEventListener('mouseleave', this._onMouseLeave);

        this._onActivate = function (evt) {
            if (SXR.isDisabled(component)) { return; }
            // activating a mixed checkbox resolves it to checked, like HTML
            const next = data.indeterminate ? true : !data.checked;
            el.setAttribute('sxr-checkbox', {checked: next, indeterminate: false});
            el.emit('change', {checked: data.checked, value: data.value});
            const guiInteractable = el.getAttribute('sxr-interactable');
            const clickActionFunction = SXR.getActionFunction(guiInteractable && guiInteractable.clickAction);
            if (clickActionFunction) clickActionFunction(evt);
        };
        el.addEventListener(data.on, this._onActivate);

        // focused keyboard operation: Enter/Space activate; a bound key
        // shortcut fires through the shared registry instead
        this._onKeyUp = function (event) {
            if (!SXR.keyboard.isActivationPress(event)) { return; }
            const interactable = el.components['sxr-interactable'];
            if (interactable && interactable.matchesEvent && interactable.matchesEvent(event)) { return; }
            if (event.preventDefault) { event.preventDefault(); }
            el.emit(data.on);
        };
        el.addEventListener('keyup', this._onKeyUp);

        this._onItemChanged = SXR.watchGuiItem(el, function () { component._rebuild(); });

        el.setAttribute('role', 'checkbox');
        el.setAttribute('tabindex', '0');
        el.setAttribute('aria-label', data.value);
        this._syncAria();
        SXR.syncDisabledVisuals(this);
    },
    _restingBoxColor: function () {
        const data = this.data;
        return (data.checked || data.indeterminate) ? data.activeColor : data.handleColor;
    },
    _syncAria: function () {
        const data = this.data;
        this.el.setAttribute('aria-checked', data.indeterminate ? 'mixed' : String(data.checked));
    },
    _buildGeometry: function () {
        const data = this.data;
        const el = this.el;
        const guiItem = this.guiItem || SXR.getItem(el);

        // invisible, raycastable hit plane spanning the box and its label
        el.setAttribute('material', `shader: flat; transparent: true; opacity: 0; depthWrite: false; color: ${data.backgroundColor}; side: front;`);
        el.setAttribute('geometry', `primitive: plane; height: ${guiItem.height}; width: ${guiItem.width};`);

        const boxSize = guiItem.height * 0.5;
        const border = document.createElement('a-rounded');
        border.setAttribute('rounded', {
            width: boxSize,
            height: boxSize,
            radius: boxSize * 0.2,
            color: data.borderColor
        });
        border.setAttribute('position', `${-guiItem.width * 0.5 + guiItem.height * 0.5} 0 0.01`);
        el.appendChild(border);

        const inner = boxSize * 0.84;
        const box = document.createElement('a-rounded');
        box.setAttribute('rounded', {
            width: inner,
            height: inner,
            radius: inner * 0.18,
            color: this._restingBoxColor()
        });
        box.setAttribute('position', '0 0 0.005');
        border.appendChild(box);

        this.border = border;
        this.box = box;
        this.boxSize = inner;
        this._setMark();
    },
    // the check mark (or dash when indeterminate) drawn as an icon
    _setMark: function () {
        const data = this.data;
        const icon = data.indeterminate ? 'minus' : (data.checked ? 'check' : '');
        if (this.markEntity) {
            if (icon && SXR.redrawIconEntity(this.markEntity, {icon, color: data.handleColor})) {
                this.markEntity.setAttribute('visible', true);
                return;
            }
            if (!icon) {
                this.markEntity.setAttribute('visible', false);
                return;
            }
            SXR.removeEntity(this.markEntity);
            this.markEntity = null;
        }
        if (!icon) { return; }
        const mark = SXR.createIconEntity({
            icon,
            width: this.boxSize,
            height: this.boxSize,
            color: data.handleColor,
            thickness: 3,
            scale: 0.9
        });
        mark.setAttribute('position', '0 0 0.01');
        this.box.appendChild(mark);
        this.markEntity = mark;
    },
    _rebuild: function () {
        const el = this.el;
        const previousItemKey = this._itemKey;
        this.guiItem = SXR.getItem(el);
        this._itemKey = [this.guiItem.width, this.guiItem.height].join('|');
        if (previousItemKey !== undefined && previousItemKey === this._itemKey) { return; }
        if (this.border) { SXR.removeEntity(this.border); }
        if (this.textEntity) { SXR.removeEntity(this.textEntity); }
        this.border = null;
        this.box = null;
        this.markEntity = null;
        this.textEntity = null;
        this._buildGeometry();
        this.setText(this.data.value);
        SXR.syncDisabledVisuals(this);
    },
    update: function (oldData) {
        const data = this.data;
        const el = this.el;
        const hasOld = oldData && Object.keys(oldData).length > 0;
        if (!hasOld) { return; }

        if (data.on !== oldData.on) {
            el.removeEventListener(oldData.on, this._onActivate);
            el.addEventListener(data.on, this._onActivate);
        }
        if (['fontSize', 'fontFamily', 'fontColor'].some(key => data[key] !== oldData[key]) || data.value !== oldData.value) {
            el.setAttribute('aria-label', data.value);
            this.setText(data.value);
        }
        if (this.border && data.borderColor !== oldData.borderColor) {
            this.border.setAttribute('rounded', 'color', data.borderColor);
        }
        if (this.box && ['checked', 'indeterminate', 'activeColor', 'handleColor'].some(key => data[key] !== oldData[key])) {
            this.box.setAttribute('rounded', 'color', this._restingBoxColor());
            this._setMark();
        }
        this._syncAria();
        SXR.syncDisabledVisuals(this);
    },
    setText: function (newText) {
        const data = this.data;
        const guiItem = this.guiItem || SXR.getItem(this.el);
        const textWidth = Math.max(0.1, guiItem.width - guiItem.height - 0.08);
        const options = {
            value: newText,
            width: textWidth,
            height: guiItem.height * 0.72,
            fontSize: SXR.normalizeFontSize(data.fontSize),
            fontFamily: data.fontFamily,
            color: data.fontColor,
            align: 'left'
        };
        if (this.textEntity && SXR.redrawTextEntity(this.textEntity, options)) { return; }
        if (this.textEntity) { SXR.removeEntity(this.textEntity); }
        const textEntity = SXR.createTextEntity(options);
        this.textEntity = textEntity;
        textEntity.setAttribute('position', `${guiItem.height - guiItem.width * 0.5 + textWidth / 2} 0 0.05`);
        this.el.appendChild(textEntity);
    },
    remove: function () {
        const el = this.el;
        SXR.cancelDisabledVisuals(this);
        el.removeEventListener('mouseenter', this._onMouseEnter);
        el.removeEventListener('mouseleave', this._onMouseLeave);
        el.removeEventListener(this.data.on, this._onActivate);
        el.removeEventListener('keyup', this._onKeyUp);
        el.removeEventListener('componentchanged', this._onItemChanged);
        if (this.textEntity) { SXR.removeEntity(this.textEntity); }
        if (this.border) { SXR.removeEntity(this.border); }
        this.textEntity = null;
        this.border = null;
        this.box = null;
        this.markEntity = null;
    }
});

AFRAME.registerPrimitive('a-sxr-checkbox', {
    defaultComponents: {
        'sxr-interactable': { },
        'sxr-item': { type: 'checkbox' },
        'sxr-checkbox': { }
    },
    mappings: {
        'onclick': 'sxr-interactable.clickAction',
        'onhover': 'sxr-interactable.hoverAction',
        'key-code': 'sxr-interactable.keyCode',
        'key': 'sxr-interactable.key',
        'width': 'sxr-item.width',
        'height': 'sxr-item.height',
        'margin': 'sxr-item.margin',
        'on': 'sxr-checkbox.on',
        'value': 'sxr-checkbox.value',
        'checked': 'sxr-checkbox.checked',
        'indeterminate': 'sxr-checkbox.indeterminate',
        'disabled': 'sxr-checkbox.disabled',
        'font-size': 'sxr-checkbox.fontSize',
        'font-family': 'sxr-checkbox.fontFamily',
        'font-color': 'sxr-checkbox.fontColor',
        'border-color': 'sxr-checkbox.borderColor',
        'background-color': 'sxr-checkbox.backgroundColor',
        'hover-color': 'sxr-checkbox.hoverColor',
        'active-color': 'sxr-checkbox.activeColor',
        'handle-color': 'sxr-checkbox.handleColor'
    }
});
