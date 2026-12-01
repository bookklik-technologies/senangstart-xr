'use strict';

const onAppendChildToContainer = function(elem, f) {
  const observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(m) {
          if (m.addedNodes.length) {
              f(m.target, m.addedNodes)
          }
          if (m.removedNodes.length) {
              f(m.target, [])
          }
      })
  })
  observer.observe(elem, {childList: true})
  return observer;
}

const inheritedStyleAttributes = {
    fontFamily: 'font-family',
    fontColor: 'font-color',
    borderColor: 'border-color',
    backgroundColor: 'background-color',
    hoverColor: 'hover-color',
    activeColor: 'active-color',
    handleColor: 'handle-color'
};

const inheritedStyles = new WeakMap();

// Children hidden with visible="false" take no space in the layout (like
// CSS display: none); children without sxr-item are ignored entirely.
const getLayoutItem = function (childElement) {
    const childGuiItem = childElement.getAttribute ? childElement.getAttribute('sxr-item') : null;
    if (!childGuiItem) { return null; }
    if (childElement.getAttribute('visible') === false) { return null; }
    return childGuiItem;
};

// componentchanged names that require a relayout
const LAYOUT_COMPONENTS = {'sxr-item': true, visible: true};

const applyInheritedStyles = function(childElement, childGuiItem, styles) {
    if (!styles) return;

    const widgetNames = Object.keys(childElement.components || {}).filter(name => name.startsWith('sxr-') && name !== 'sxr-item' && name !== 'sxr-interactable');
    const declaredName = `sxr-${childGuiItem.type}`;
    const componentName = widgetNames.includes(declaredName) ? declaredName : widgetNames[0] || declaredName;
    const component = AFRAME.components[componentName];
    if (!component || !component.schema) return;

    Object.keys(inheritedStyleAttributes).forEach(function(styleName) {
        if (!component.schema[styleName]) return;

        const attributeName = inheritedStyleAttributes[styleName];
        const previous = inheritedStyles.get(childElement) || {};
        const current = childElement.getAttribute(attributeName);
        const domData = childElement.getDOMAttribute ? childElement.getDOMAttribute(componentName) : null;
        if (childElement.hasAttribute(attributeName) && current !== previous[styleName]) return;
        if (domData && Object.prototype.hasOwnProperty.call(domData, styleName) &&
            domData[styleName] !== previous[styleName]) return;

        const styleValue = styles[styleName];
        if (styleValue === undefined || styleValue === null || styleValue === '') return;

        if (previous[styleName] === styleValue) return;
        previous[styleName] = styleValue;
        inheritedStyles.set(childElement, previous);
        // Primitive mappings are public; ordinary entities need component data.
        if (childElement.tagName && childElement.tagName.toLowerCase() === 'a-entity') {
            childElement.setAttribute(componentName, styleName, styleValue);
        } else {
            childElement.setAttribute(attributeName, styleValue);
        }
    });
};

// Normalize style values: documented camelCase values plus the CSS kebab
// aliases map onto the supported set; anything else falls back to the
// default. Keeps the layout robust against free-form author input.
const normalizeFlexValue = function (value, aliases, fallback) {
    const normalized = String(value || '').trim();
    if (!normalized) { return fallback; }
    const key = normalized.replace(/[-_]/g, '').toLowerCase();
    return aliases[key] || fallback;
};

const DIRECTION_ALIASES = {
    row: 'row',
    column: 'column',
};
const WRAP_ALIASES = {
    nowrap: 'nowrap',
    wrap: 'wrap',
};
const JUSTIFY_ALIASES = {
    flexstart: 'flexStart',
    start: 'flexStart',
    center: 'center',
    flexend: 'flexEnd',
    end: 'flexEnd',
    spacebetween: 'spaceBetween',
    between: 'spaceBetween',
    spacearound: 'spaceAround',
    around: 'spaceAround',
    spaceevenly: 'spaceEvenly',
    evenly: 'spaceEvenly',
};
const ALIGN_ALIASES = {
    flexstart: 'flexStart',
    start: 'flexStart',
    center: 'center',
    flexend: 'flexEnd',
    end: 'flexEnd',
};

AFRAME.registerComponent('sxr-flex-container', {
    dependencies: ['sxr-item'],
    schema: {
        flexDirection: { type: 'string', default: 'row' },
        flexWrap: { type: 'string', default: 'nowrap' },
        justifyContent: { type: 'string', default: 'flexStart' },
        alignItems: { type: 'string', default: 'flexStart' },
        itemPadding: { type: 'number', default: 0.0 },
        opacity: { type: 'number', default: 0.0 },
        isTopContainer: {type: 'boolean', default: false},
        panelColor: {type: 'string', default: SXR.colors.surface},
        panelRounded: { type: 'number', default: 0.05 },

        fontFamily: {type: 'string', default: SXR.fonts.default},
        fontColor: {type: 'string', default: SXR.colors.onSurface},
        borderColor: {type: 'string', default: SXR.colors.border},
        backgroundColor: {type: 'string', default: SXR.colors.surface},
        hoverColor: {type: 'string', default: SXR.colors.secondary},
        activeColor: {type: 'string', default: SXR.colors.primary},
        handleColor: {type: 'string', default: SXR.colors.onSurface},
        // Legacy programmatic style objects remain supported through a real
        // custom property parser, rather than an invalid nested schema.
        styles: {
            default: {},
            parse: function (value) {
                if (value && typeof value === 'object' && !Array.isArray(value)) return {...value};
                try {
                    const parsed = JSON.parse(value);
                    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
                } catch { return {}; }
            },
            stringify: JSON.stringify
        }

    },
    init: function () {
        const component = this;
        this._removed = false;
        this._loadingChildren = new Map();
        this._childWatchers = new Map();
        // one MutationObserver per component instance; appended AND removed
        // children trigger a debounced layout() instead of a full re-init
        if (!this._mutationObserver) {
            this._mutationObserver = onAppendChildToContainer(this.el, function (containerElement, addedNodes) {
                const flexContainer = containerElement.components['sxr-flex-container'];
                if (!flexContainer) { return; }
                const addedChildren = [];
                for (let i = 0; i < addedNodes.length; i++) {
                    if (addedNodes[i].nodeType === 1) { addedChildren.push(addedNodes[i]); }
                }
                // a removal batch has no added nodes: relayout unconditionally
                flexContainer._scheduleLayout(addedChildren, addedChildren.length === 0);
            });
        }

        // relayout when the container's or a child's dimensions change live
        this._onComponentChanged = function (evt) {
            if (!evt.detail || evt.detail.name !== 'sxr-item') { return; }
            component._scheduleLayout([], true);
        };
        this.el.addEventListener('componentchanged', this._onComponentChanged);

        this.layout();
    },
    update: function (oldData) {
        const hasOld = oldData && Object.keys(oldData).length > 0;
        if (!hasOld) { return; }
        const layoutKeys = ['flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'itemPadding', 'isTopContainer', 'panelColor', 'panelRounded', 'opacity', ...Object.keys(inheritedStyleAttributes)];
        const changed = layoutKeys.some(function (key) { return oldData[key] !== this.data[key]; }, this)
            || JSON.stringify(oldData.styles) !== JSON.stringify(this.data.styles);
        if (changed) {
            this.layout();
        }
    },
    // coalesce bursts of appended/removed children into a single re-layout;
    // force=true relayouts even when no pending child has loaded (removals)
    _scheduleLayout: function (addedChildren, force) {
        const flexContainer = this;
        if (this._removed) return;
        this._forceLayout = this._forceLayout || force === true;
        flexContainer._pendingChildren = (flexContainer._pendingChildren || []).concat(addedChildren);
        if (flexContainer._layoutScheduled) { return; }
        flexContainer._layoutScheduled = true;
        flexContainer._layoutTimer = setTimeout(function () {
            flexContainer._layoutTimer = null;
            flexContainer._layoutScheduled = false;
            const pending = flexContainer._pendingChildren || [];
            flexContainer._pendingChildren = [];
            if (flexContainer._removed) return;
            let shouldLayout = flexContainer._forceLayout;
            flexContainer._forceLayout = false;
            pending.forEach(function (child) {
                if (child.hasLoaded) {
                    shouldLayout = true;
                } else {
                    if (!flexContainer._loadingChildren.has(child)) {
                        const onLoaded = function () {
                            flexContainer._loadingChildren.delete(child);
                            if (!flexContainer._removed) flexContainer.layout();
                        };
                        flexContainer._loadingChildren.set(child, onLoaded);
                        child.addEventListener('loaded', onLoaded, { once: true });
                    }
                }
            });
            if (shouldLayout) { flexContainer.layout(); }
        }, 0);
    },
    layout: function () {
        if (this._removed) return;
        const containerGuiItem = SXR.getItem(this.el);
        const styles = {};
        const authored = this.el.getDOMAttribute ? this.el.getDOMAttribute('sxr-flex-container') || {} : {};
        Object.keys(inheritedStyleAttributes).forEach(key => {
            const legacy = this.data.styles || {};
            styles[key] = Object.prototype.hasOwnProperty.call(authored, key)
                ? this.data[key] : legacy[key] === undefined ? this.data[key] : legacy[key];
        });

        const flexDirection = normalizeFlexValue(this.data.flexDirection, DIRECTION_ALIASES, 'row');
        const justifyContent = normalizeFlexValue(this.data.justifyContent, JUSTIFY_ALIASES, 'flexStart');
        const alignItems = normalizeFlexValue(this.data.alignItems, ALIGN_ALIASES, 'flexStart');
        // itemPadding is spacing BETWEEN children (not around the group)
        const itemPadding = Math.max(0, Number(this.data.itemPadding) || 0);

        if (this.data.isTopContainer) {
            this.setBackground();
        }else{
            this.el.setAttribute('rounded', {
                height: containerGuiItem.height,
                width: containerGuiItem.width,
                opacity: this.data.opacity,
                color: this.data.panelColor,
                radius: this.data.panelRounded,
                // solid panels write depth so scene geometry behind them
                // cannot paint over them; see-through panels must not
                depthWrite: this.data.opacity >= 1,
                polygonOffset: true,
                polygonOffsetFactor: 1,
                renderOrder: -100
            });
        }

        this.children = this.el.getChildEntities();
        // A-Frame componentchanged events do not bubble. Subscribe to each
        // direct child, and release subscriptions when children leave.
        if (this._childWatchers) {
            this._childWatchers.forEach((handler, child) => {
                if (!this.children.includes(child)) {
                    child.removeEventListener('componentchanged', handler);
                    this._childWatchers.delete(child);
                }
            });
            this.children.forEach(child => {
                if (this._childWatchers.has(child)) return;
                const handler = evt => {
                    if (evt.detail && LAYOUT_COMPONENTS[evt.detail.name]) this._scheduleLayout([], true);
                };
                child.addEventListener('componentchanged', handler);
                this._childWatchers.set(child, handler);
            });
        }

        const isRow = flexDirection === 'row';
        const wrap = normalizeFlexValue(this.data.flexWrap, WRAP_ALIASES, 'nowrap') === 'wrap';
        const mainExtent = isRow ? containerGuiItem.width : containerGuiItem.height;
        const crossExtent = isRow ? containerGuiItem.height : containerGuiItem.width;

        // Measure every laid-out child in main/cross terms. Row: main runs
        // left->right (margins w/y), cross runs top->bottom (margins x/z).
        // Column: main runs top->bottom (x/z), cross runs left->right (w/y).
        const items = [];
        this.children.forEach(function (childElement) {
            const childGuiItem = getLayoutItem(childElement);
            if (!childGuiItem) { return; }
            const margin = childGuiItem.margin || {x: 0, y: 0, z: 0, w: 0};
            const size = isRow ? childGuiItem.width : childGuiItem.height;
            const crossSize = isRow ? childGuiItem.height : childGuiItem.width;
            const mainStartMargin = isRow ? margin.w : margin.x;
            const mainEndMargin = isRow ? margin.y : margin.z;
            const crossStartMargin = isRow ? margin.x : margin.w;
            const crossEndMargin = isRow ? margin.z : margin.y;
            items.push({
                childElement, childGuiItem, size, crossSize,
                mainStartMargin, crossStartMargin, crossEndMargin,
                outer: mainStartMargin + size + mainEndMargin,
                crossOuter: crossStartMargin + crossSize + crossEndMargin,
            });
        });

        // Break into lines. Without wrapping there is a single line whose
        // cross box is the whole container; with flex-wrap="wrap" children
        // flow onto a new line once the next one would overflow, and lines
        // stack from the cross-axis start, separated by item-padding.
        const lines = [];
        let current = null;
        items.forEach(function (item) {
            const needsBreak = wrap && current && current.items.length > 0 &&
                current.extent + itemPadding + item.outer > mainExtent + 1e-9;
            if (!current || needsBreak) {
                current = {items: [], extent: 0, cross: 0};
                lines.push(current);
            }
            current.extent += (current.items.length ? itemPadding : 0) + item.outer;
            current.cross = Math.max(current.cross, item.crossOuter);
            current.items.push(item);
        });
        let lineStart = 0;
        lines.forEach(function (line) {
            line.crossStart = lineStart;
            if (!wrap) { line.cross = crossExtent; }
            lineStart += line.cross + itemPadding;
        });

        // Free space along the main axis positions each line (start/center/
        // end) or is distributed between its children (space-between/around/
        // evenly, as in CSS flexbox; with no free space, space-between packs
        // at the start and space-around/evenly center the line).
        const distribute = function (line) {
            const count = line.items.length;
            const freeSpace = mainExtent - line.extent;
            let mainStart = 0;
            let extraGap = 0;
            if (justifyContent === 'center') {
                mainStart = freeSpace * 0.5;
            } else if (justifyContent === 'flexEnd') {
                mainStart = freeSpace;
            } else if (justifyContent === 'spaceBetween') {
                if (count > 1 && freeSpace > 0) { extraGap = freeSpace / (count - 1); }
            } else if (justifyContent === 'spaceAround') {
                if (freeSpace > 0) {
                    extraGap = freeSpace / count;
                    mainStart = extraGap * 0.5;
                } else {
                    mainStart = freeSpace * 0.5;
                }
            } else if (justifyContent === 'spaceEvenly') {
                if (freeSpace > 0) {
                    extraGap = freeSpace / (count + 1);
                    mainStart = extraGap;
                } else {
                    mainStart = freeSpace * 0.5;
                }
            }
            return {mainStart, gap: itemPadding + extraGap};
        };

        lines.forEach(function (line) {
            const spacing = distribute(line);
            let cursor = spacing.mainStart;
            line.items.forEach(function (item) {
                const childElement = item.childElement;
                const childGuiItem = item.childGuiItem;
                applyInheritedStyles(childElement, childGuiItem, styles);

                // centers measured from the container's top-left corner
                const mainCenter = cursor + item.mainStartMargin + item.size * 0.5;
                cursor += item.outer + spacing.gap;
                let crossCenter;
                if (alignItems === 'center') {
                    crossCenter = line.crossStart + line.cross * 0.5;
                } else if (alignItems === 'flexEnd') {
                    crossCenter = line.crossStart + line.cross - item.crossEndMargin - item.crossSize * 0.5;
                } else {
                    crossCenter = line.crossStart + item.crossStartMargin + item.crossSize * 0.5;
                }

                // convert to A-Frame container coordinates (0, 0 is center)
                const childPositionX = isRow
                    ? -containerGuiItem.width * 0.5 + mainCenter
                    : -containerGuiItem.width * 0.5 + crossCenter;
                const childPositionY = isRow
                    ? containerGuiItem.height * 0.5 - crossCenter
                    : containerGuiItem.height * 0.5 - mainCenter;
                childElement.setAttribute('position', `${childPositionX} ${childPositionY} 0.01`);
                // only give anonymous children a hit-plane; widget-owned
                // geometry (button/toggle/... planes) must not be replaced
                if (childGuiItem.type !== 'label' && !childElement.getAttribute('geometry')) {
                    childElement.setAttribute('geometry', `primitive: plane; height: ${childGuiItem.height}; width: ${childGuiItem.width};`);
                }

                const childFlexContainer = childElement.components && childElement.components['sxr-flex-container'];
                if (childFlexContainer) {
                    childFlexContainer.setBackground();
                }
            });
        });

    },
    remove: function () {
        this._removed = true;
        if (this._loadingChildren) {
            this._loadingChildren.forEach((handler, child) => child.removeEventListener('loaded', handler));
            this._loadingChildren.clear();
        }
        if (this._childWatchers) {
            this._childWatchers.forEach((handler, child) => child.removeEventListener('componentchanged', handler));
            this._childWatchers.clear();
        }
        if (this._mutationObserver) {
            this._mutationObserver.disconnect();
            this._mutationObserver = null;
        }
        if (this._onComponentChanged) {
            this.el.removeEventListener('componentchanged', this._onComponentChanged);
            this._onComponentChanged = null;
        }
        if (this._layoutTimer) {
            clearTimeout(this._layoutTimer);
            this._layoutTimer = null;
        }
        this._layoutScheduled = false;
        this._pendingChildren = [];
        if (this.panelBackground) {
            SXR.removeEntity(this.panelBackground);
            this.panelBackground = null;
        }
    },
    setBackground: function () {
        if (this.data.opacity > 0) {
            const guiItem = SXR.getItem(this.el);
            const panelBackground = this.panelBackground || document.createElement("a-entity");
            panelBackground.setAttribute('rounded', {
                height: guiItem.height,
                width: guiItem.width,
                opacity: this.data.opacity,
                color: this.data.panelColor,
                radius: this.data.panelRounded,
                // solid panels write depth so scene geometry behind them
                // cannot paint over them; see-through panels must not
                depthWrite: this.data.opacity >= 1,
                polygonOffset: true,
                polygonOffsetFactor: 2,
                renderOrder: -100
            });
            panelBackground.setAttribute('position', this.el.getAttribute("position").x + ' ' + this.el.getAttribute("position").y + ' ' + (this.el.getAttribute("position").z - 0.0125));
            panelBackground.setAttribute('rotation', this.el.getAttribute("rotation").x + ' ' + this.el.getAttribute("rotation").y + ' ' + this.el.getAttribute("rotation").z);
            if (!this.panelBackground) {
                if (!this.el.parentNode) { return; }
                this.el.parentNode.insertBefore(panelBackground, this.el);
                this.panelBackground = panelBackground;
            }
        } else if (this.panelBackground) {
            SXR.removeEntity(this.panelBackground);
            this.panelBackground = null;
        }

    },

});

AFRAME.registerPrimitive( 'a-sxr-flex-container', {
    defaultComponents: {
        'sxr-item': { type: 'flex-container' },
        'sxr-flex-container': { }
    },
    mappings: {
        'width': 'sxr-item.width',
        'height': 'sxr-item.height',
        'margin': 'sxr-item.margin',
        'flex-direction': 'sxr-flex-container.flexDirection',
        'flex-wrap': 'sxr-flex-container.flexWrap',
        'justify-content': 'sxr-flex-container.justifyContent',
        'align-items': 'sxr-flex-container.alignItems',
        'item-padding': 'sxr-flex-container.itemPadding',
        'opacity': 'sxr-flex-container.opacity',
        'is-top-container': 'sxr-flex-container.isTopContainer',
        'panel-color': 'sxr-flex-container.panelColor',
        'panel-rounded': 'sxr-flex-container.panelRounded',
        'font-family': 'sxr-flex-container.fontFamily',
        'font-color': 'sxr-flex-container.fontColor',
        'border-color': 'sxr-flex-container.borderColor',
        'background-color': 'sxr-flex-container.backgroundColor',
        'hover-color': 'sxr-flex-container.hoverColor',
        'active-color': 'sxr-flex-container.activeColor',
        'handle-color': 'sxr-flex-container.handleColor',
    }
});
