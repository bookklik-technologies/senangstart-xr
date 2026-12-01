/**
 * Stability + versatility features:
 * - pure helpers (clamp01, resolveRangeValue, isDisabled, disabled visuals,
 *   findComponentElements, getCursorPlanePoint)
 * - duplicate bundle loads are skipped instead of throwing
 * - sliders: min/max/step, input/change events, drag via the cursor ray,
 *   disabled state, programmatic setValue()
 * - toggle / radio / button: change events and `disabled`
 * - radio groups resolve primitives scene-wide
 * - flex-container: space-between / around / evenly and hidden children
 */
const {
  createSXR, setupAFRAME, teardownAFRAME, createComponentInstance,
  stubCreateElement, makeEntity,
} = require('./helpers');
const utils = require('../src/scripts/utils.js');

const itemGetter = (item, interactable) => jest.fn((name) => {
  if (name === 'sxr-item') return item;
  if (name === 'sxr-interactable') return interactable || {clickAction: ''};
  return null;
});

// emulate the A-Frame event object for a mock emit(name, detail)
const recordEvents = (el, names) => {
  const events = [];
  names.forEach((name) => el.addEventListener(name, (evt) => events.push([name, evt.detail])));
  return events;
};

describe('utils', () => {
  test('clamp01 clamps and rejects non-numbers', () => {
    expect(utils.clamp01(-1)).toBe(0);
    expect(utils.clamp01(2)).toBe(1);
    expect(utils.clamp01('0.25')).toBe(0.25);
    expect(utils.clamp01('nope')).toBe(0);
  });

  test('resolveRangeValue maps, snaps and strips float noise', () => {
    expect(utils.resolveRangeValue(0.5, 0, 10, 0)).toEqual({percent: 0.5, value: 5});
    expect(utils.resolveRangeValue(0.34, 0, 10, 1)).toEqual({percent: 0.3, value: 3});
    expect(utils.resolveRangeValue(0.3, 0, 1, 0.1).value).toBe(0.3);
    expect(utils.resolveRangeValue(5, 0, 10, 1)).toEqual({percent: 1, value: 10});
    // inverted ranges are allowed (max < min)
    expect(utils.resolveRangeValue(0.25, 100, 0, 0).value).toBe(75);
    // a degenerate range never divides by zero
    expect(utils.resolveRangeValue(0.7, 3, 3, 1)).toEqual({percent: 0.7, value: 3});
    // a step larger than the range leaves only `min` reachable (like HTML)
    expect(utils.resolveRangeValue(0.8, 0, 1, 5).value).toBe(0);
  });

  test('isDisabled honours `disabled` and legacy `active="false"`', () => {
    expect(utils.isDisabled({data: {disabled: true}})).toBe(true);
    expect(utils.isDisabled({data: {active: false}})).toBe(true);
    expect(utils.isDisabled({data: {active: true, disabled: false}})).toBe(false);
    expect(utils.isDisabled(null)).toBe(false);
  });

  test('applyDisabledVisuals dims every material and restores it exactly', () => {
    const solid = {opacity: 1, transparent: false};
    const faded = {opacity: 0.5, transparent: true};
    const el = makeEntity();
    el.object3D = {traverse: (fn) => [{material: solid}, {material: [faded]}, {}].forEach(fn)};

    utils.applyDisabledVisuals(el, true);
    expect(el.attributes['aria-disabled']).toBe('true');
    expect(solid.opacity).toBeCloseTo(utils.DISABLED_OPACITY);
    expect(solid.transparent).toBe(true);
    expect(faded.opacity).toBeCloseTo(0.5 * utils.DISABLED_OPACITY);

    // idempotent while disabled
    utils.applyDisabledVisuals(el, true);
    expect(solid.opacity).toBeCloseTo(utils.DISABLED_OPACITY);

    // a material update that resets opacity is re-dimmed
    solid.opacity = 1;
    utils.applyDisabledVisuals(el, true);
    expect(solid.opacity).toBeCloseTo(utils.DISABLED_OPACITY);

    utils.applyDisabledVisuals(el, false);
    expect(el.attributes['aria-disabled']).toBe('false');
    expect(solid).toMatchObject({opacity: 1, transparent: false});
    expect(faded).toMatchObject({opacity: 0.5, transparent: true});
    expect(solid.userData.sxrDimmed).toBeUndefined();
  });

  test('dimming scales alphaTest so alpha-tested surfaces stay visible', () => {
    const cutout = {opacity: 1, transparent: false, alphaTest: 0.5};
    const el = makeEntity();
    el.object3D = {traverse: (fn) => fn({material: cutout})};
    utils.applyDisabledVisuals(el, true);
    // final alpha (opacity) must stay at or above the alphaTest threshold
    expect(cutout.opacity).toBeGreaterThanOrEqual(cutout.alphaTest);
    expect(cutout.alphaTest).toBeCloseTo(0.5 * utils.DISABLED_OPACITY);
    utils.applyDisabledVisuals(el, false);
    expect(cutout).toMatchObject({opacity: 1, transparent: false, alphaTest: 0.5});
  });

  test('findComponentElements matches initialized components, not attributes', () => {
    const root = document.createElement('div');
    const primitive = document.createElement('a-sxr-radio');
    primitive.components = {'sxr-radio': {}};
    const nested = document.createElement('div');
    const entity = document.createElement('a-entity');
    entity.components = {'sxr-radio': {}};
    nested.appendChild(entity);
    const other = document.createElement('a-entity');
    other.components = {'sxr-toggle': {}};
    root.append(primitive, nested, other);

    expect(utils.findComponentElements(root, 'sxr-radio')).toEqual([primitive, entity]);
    expect(utils.findComponentElements({}, 'sxr-radio')).toEqual([]);
  });

  test('getCursorPlanePoint falls back to the raycaster intersection', () => {
    global.AFRAME = {THREE: {}};
    const point = {x: 1, y: 2, z: 3};
    const cursorEl = {components: {raycaster: {getIntersection: () => ({point})}}};
    expect(utils.getCursorPlanePoint(cursorEl, {}, null)).toBe(point);
    expect(utils.getCursorPlanePoint({components: {}}, {}, null)).toBeNull();
    delete global.AFRAME;
  });
});

describe('duplicate bundle load', () => {
  afterEach(() => {
    teardownAFRAME();
    jest.restoreAllMocks();
  });

  test('a second load is skipped with a warning instead of throwing', () => {
    setupAFRAME([]);
    global.AFRAME.components = {'sxr-item': {}};
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.isolateModules(() => {
      expect(() => require('../src/index.js')).not.toThrow();
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('skipping duplicate load'));
    expect(global.AFRAME.registerComponent).not.toHaveBeenCalled();
  });
});

describe('widgets', () => {
  let components;
  let createElementSpy;

  beforeAll(() => {
    global.SXR = createSXR().SXR;
    global.THREE = {
      Vector3: class {
        constructor() { this.x = 0; this.y = 0; this.z = 0; }
        copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
      },
    };
    ({components} = setupAFRAME([
      'sxr-slider', 'sxr-vertical-slider', 'sxr-toggle', 'sxr-radio', 'sxr-button',
      'sxr-flex-container',
    ]));
    require('../src/components/slider.js');
    require('../src/components/vertical-slider.js');
    require('../src/components/toggle.js');
    require('../src/components/radio.js');
    require('../src/components/button.js');
    require('../src/components/flex-container.js');
  });

  afterAll(() => {
    teardownAFRAME();
    delete global.SXR;
    delete global.THREE;
  });

  beforeEach(() => {
    createElementSpy = stubCreateElement({mock: true});
  });

  afterEach(() => {
    createElementSpy.mockRestore();
  });

  // ---- sliders -------------------------------------------------------------

  const sliderData = (overrides) => Object.assign({
    activeColor: '#2563EB', backgroundColor: '#F1F5F9', borderColor: '#1B1B1F',
    disabled: false, handleColor: '#F1F5F9', handleInnerDepth: 0.02,
    handleInnerRadius: 0.13, handleOuterDepth: 0.04, handleOuterRadius: 0.17,
    hoverColor: '#0EA5E9', keyboardStep: 0.05, leftRightPadding: 0.25,
    max: 1, min: 0, percent: 0.5, sliderBarHeight: 0.05, sliderBarDepth: 0.03,
    step: 0, topBottomPadding: 0.125,
  }, overrides);

  // track = 3 - 2 * 0.25 = 2.5 wide; worldToLocal is the identity
  const initSlider = (overrides) => {
    const created = createComponentInstance(
      'sxr-slider', components['sxr-slider'], sliderData(overrides),
      {getAttribute: itemGetter({width: 3, height: 0.5})}
    );
    created.el.object3D = {updateMatrixWorld: jest.fn(), worldToLocal: (v) => v};
    created.instance.init();
    created.events = recordEvents(created.el, ['input', 'change']);
    return created;
  };
  const pointAt = (percent) => ({x: -1.25 + percent * 2.5, y: 0, z: 0});

  test('slider snaps clicks to step and reports the range value', () => {
    const {instance, listeners, events, el} = initSlider({min: 0, max: 10, step: 1, percent: 0});

    listeners.click[0]({detail: {intersection: {point: pointAt(0.34)}}});

    expect(instance.data.percent).toBeCloseTo(0.3);
    expect(instance.getValue()).toBe(3);
    expect(events).toEqual([
      ['input', {percent: 0.3, value: 3, source: 'pointer'}],
      ['change', {percent: 0.3, value: 3, source: 'pointer'}],
    ]);
    expect(el.attributes['aria-valuenow']).toBe('3');
    expect(el.attributes['aria-valuemax']).toBe('10');
  });

  test('clicking the current value emits no events', () => {
    const {listeners, events} = initSlider({percent: 0.5});
    listeners.click[0]({detail: {intersection: {point: pointAt(0.5)}}});
    expect(events).toEqual([]);
  });

  test('keyboard arrows move one step when a step is set', () => {
    const {instance, listeners, events} = initSlider({min: 0, max: 4, step: 1, percent: 0.5});
    listeners.keyup[0]({key: 'ArrowRight', preventDefault: jest.fn()});
    expect(instance.getValue()).toBe(3);
    expect(events.map((e) => e[0])).toEqual(['input', 'change']);
    expect(events[1][1].source).toBe('keyboard');
  });

  test('drag streams input events and commits one change on release', () => {
    const {instance, listeners, events} = initSlider({percent: 0});
    const cursorEl = makeEntity();
    let rayPoint = pointAt(0.2);
    cursorEl.components = {raycaster: {getIntersection: () => ({point: rayPoint})}};

    listeners.mousedown[0]({detail: {cursorEl, intersection: {point: pointAt(0.2)}}});
    expect(instance.data.percent).toBeCloseTo(0.2);

    rayPoint = pointAt(0.6);
    instance.tick();
    rayPoint = pointAt(5); // past the end of the track
    instance.tick();
    expect(instance.data.percent).toBe(1);
    expect(events.every((e) => e[0] === 'input')).toBe(true);
    expect(events).toHaveLength(3);

    cursorEl.emit('mouseup');
    expect(events[events.length - 1]).toEqual(['change', {percent: 1, value: 1, source: 'pointer'}]);

    // released: further ray movement is ignored and the listener is gone
    rayPoint = pointAt(0.1);
    instance.tick();
    expect(instance.data.percent).toBe(1);
    expect(cursorEl.listeners.mouseup).toHaveLength(0);
  });

  test('removing a slider mid-drag releases the cursor listeners', () => {
    const {instance, listeners} = initSlider();
    const cursorEl = makeEntity();
    cursorEl.components = {raycaster: {getIntersection: () => null}};
    listeners.mousedown[0]({detail: {cursorEl, intersection: {point: pointAt(0.5)}}});
    expect(cursorEl.listeners.mouseup).toHaveLength(1);
    instance.remove();
    expect(cursorEl.listeners.mouseup).toHaveLength(0);
  });

  test('disabled slider ignores pointer, drag and keyboard input', () => {
    const {instance, listeners, events, el} = initSlider({disabled: true});
    const cursorEl = makeEntity();
    listeners.click[0]({detail: {intersection: {point: pointAt(0.9)}}});
    listeners.mousedown[0]({detail: {cursorEl, intersection: {point: pointAt(0.9)}}});
    listeners.keyup[0]({key: 'End', preventDefault: jest.fn()});
    expect(instance.data.percent).toBe(0.5);
    expect(events).toEqual([]);
    expect(el.attributes['aria-disabled']).toBe('true');
  });

  test('programmatic setValue moves the slider without events', () => {
    const {instance, events, listeners} = initSlider({min: -5, max: 5, percent: 0.5});
    instance.setValue(2.5);
    expect(instance.data.percent).toBeCloseTo(0.75);
    expect(instance.getValue()).toBeCloseTo(2.5);
    expect(events).toEqual([]);
    // the new value is the committed baseline: clicking it again is silent
    listeners.click[0]({detail: {intersection: {point: pointAt(0.75)}}});
    expect(events).toEqual([]);
  });

  test('vertical slider supports range, events and drag', () => {
    const data = {
      activeColor: '#2563EB', backgroundColor: '#F1F5F9', borderColor: '#1B1B1F',
      disabled: false, handleColor: '#F1F5F9', handleInnerDepth: 0.02,
      handleInnerRadius: 0.13, handleOuterDepth: 0.04, handleOuterRadius: 0.17,
      hoverColor: '#0EA5E9', hoverFontSize: 0.2, hoverHeight: 0.35, hoverPercent: 0,
      hoverWidth: 0.7, keyboardStep: 0.05, max: 100, min: 0, percent: 0, opacity: 1,
      outputFontSize: 0.2, outputFunction: '', outputTextDepth: 0.25, outputWidth: 1,
      sliderBarDepth: 0.03, sliderBarWidth: 0.08, step: 10, topBottomPadding: 0.25,
    };
    const {el, instance, listeners} = createComponentInstance(
      'sxr-vertical-slider', components['sxr-vertical-slider'], data,
      {getAttribute: itemGetter({width: 0.5, height: 2.5})}
    );
    el.object3D = {updateMatrixWorld: jest.fn(), worldToLocal: (v) => v};
    el.sceneEl = {time: 0};
    instance.init();
    // without an output-function the value label shows the range value
    expect(instance.valueLabel.attributes.value).toBe('0');
    const events = recordEvents(el, ['input', 'change']);
    // track = 2.5 - 2 * 0.25 = 2 tall: percent p sits at y = -1 + 2p
    const cursorEl = makeEntity();
    let y = -1 + 2 * 0.42;
    cursorEl.components = {raycaster: {getIntersection: () => ({point: {x: 0, y, z: 0}})}};

    listeners.mousedown[0]({detail: {cursorEl, intersection: {point: {x: 0, y, z: 0}}}});
    expect(instance.getValue()).toBe(40);
    y = 0.5;
    instance.tick();
    expect(instance.getValue()).toBe(80);
    cursorEl.emit('mouseup');

    expect(events.map((e) => e[0])).toEqual(['input', 'input', 'change']);
    expect(events[2][1]).toEqual({percent: 0.8, value: 80, source: 'pointer'});
    expect(el.attributes['aria-valuenow']).toBe('80');
    expect(instance.valueLabel.attributes.value).toBe('80');
  });

  // ---- toggle / radio / button ---------------------------------------------

  const toggleData = (overrides) => Object.assign({
    on: 'click', value: 'Wi-Fi', toggle: false, toggleState: false, active: true,
    disabled: false, checked: false, borderWidth: 1, fontSize: 0.2, fontFamily: 'f.ttf',
    fontColor: '#161618', borderColor: '#1B1B1F', backgroundColor: '#F1F5F9',
    hoverColor: '#0EA5E9', activeColor: '#2563EB', handleColor: '#F1F5F9',
  }, overrides);

  test('toggle emits change with its new state', () => {
    const {el, instance, listeners} = createComponentInstance(
      'sxr-toggle', components['sxr-toggle'], toggleData(),
      {getAttribute: itemGetter({width: 2.5, height: 0.75})}
    );
    instance.init();
    const events = recordEvents(el, ['change']);
    listeners.click[0]({});
    listeners.click[0]({});
    expect(events).toEqual([
      ['change', {checked: true, value: 'Wi-Fi'}],
      ['change', {checked: false, value: 'Wi-Fi'}],
    ]);
  });

  test('toggle `disabled` blocks activation like active="false"', () => {
    const {el, instance, listeners} = createComponentInstance(
      'sxr-toggle', components['sxr-toggle'], toggleData({disabled: true}),
      {getAttribute: itemGetter({width: 2.5, height: 0.75})}
    );
    instance.init();
    const events = recordEvents(el, ['change']);
    listeners.click[0]({});
    expect(instance.data.checked).toBe(false);
    expect(events).toEqual([]);
    expect(el.attributes['aria-disabled']).toBe('true');
  });

  const radioData = (overrides) => Object.assign({
    on: 'click', value: 'A', group: 'g', active: true, disabled: false, toggle: false,
    toggleState: false, checked: false, radiosizecoef: 1, fontSize: 0.2, fontFamily: 'f.ttf',
    fontColor: '#161618', borderColor: '#1B1B1F', backgroundColor: '#F1F5F9',
    hoverColor: '#0EA5E9', activeColor: '#2563EB', handleColor: '#202127',
  }, overrides);

  test('radio groups find primitive siblings anywhere in the scene', () => {
    // real DOM nodes so querySelectorAll works; components are attached
    // the way A-Frame does for primitives (no `sxr-radio` DOM attribute)
    createElementSpy.mockRestore();
    const scene = document.createElement('a-scene');
    const panelA = document.createElement('a-entity');
    const panelB = document.createElement('a-entity');
    const nodes = [document.createElement('a-sxr-radio'), document.createElement('a-sxr-radio')];
    panelA.appendChild(nodes[0]);
    panelB.appendChild(nodes[1]);
    scene.append(panelA, panelB);
    createElementSpy = stubCreateElement({mock: true});

    const makeRadio = (index, value) => {
      const node = nodes[index];
      const {el, instance, listeners} = createComponentInstance(
        'sxr-radio', components['sxr-radio'], radioData({value}),
        {getAttribute: itemGetter({width: 2.5, height: 0.75})}
      );
      // graft the mock entity's API onto the real node
      node.components = el.components;
      node.emit = el.emit;
      instance.el.sceneEl = scene;
      instance.init();
      return {node, el, instance, listeners};
    };
    const a = makeRadio(0, 'A');
    const b = makeRadio(1, 'B');

    a.listeners.click[0]({});
    expect(a.instance.data.checked).toBe(true);
    b.listeners.click[0]({});
    expect(b.instance.data.checked).toBe(true);
    expect(a.instance.data.checked).toBe(false);
  });

  test('radio emits change only for the newly selected radio', () => {
    const {el, instance, listeners} = createComponentInstance(
      'sxr-radio', components['sxr-radio'], radioData({group: ''}),
      {getAttribute: itemGetter({width: 2.5, height: 0.75})}
    );
    instance.init();
    const events = recordEvents(el, ['change']);
    listeners.click[0]({});
    listeners.click[0]({}); // already selected: no-op
    expect(events).toEqual([['change', {checked: true, value: 'A', group: ''}]]);
  });

  const buttonData = (overrides) => Object.assign({
    on: 'click', disabled: false, value: 'Go', fontSize: 0.2, fontFamily: 'f.ttf',
    fontColor: '#F1F5F9', borderColor: '#1B1B1F', focusColor: '#0EA5E9',
    backgroundColor: '#202127', hoverColor: '#0EA5E9', activeColor: '#2563EB',
    toggle: false, toggleState: false,
  }, overrides);

  const initButton = (overrides) => {
    const clickAction = jest.fn();
    window.buttonCb = clickAction;
    const created = createComponentInstance(
      'sxr-button', components['sxr-button'], buttonData(overrides),
      {getAttribute: itemGetter({width: 1, height: 0.5, gap: 0.025, depth: 0.02, baseDepth: 0.01, radius: 0},
        {clickAction: 'buttonCb'})}
    );
    created.instance.init();
    created.clickAction = clickAction;
    return created;
  };

  test('toggle-mode button emits change with toggleState', () => {
    const {el, listeners} = initButton({toggle: true});
    const events = recordEvents(el, ['change']);
    listeners.click[0]({});
    expect(events).toEqual([['change', {toggleState: true}]]);
  });

  test('disabled button skips callback, hover and activation flash', () => {
    const {instance, listeners, clickAction} = initButton({disabled: true});
    listeners.mouseenter[0]();
    listeners.click[0]({});
    expect(clickAction).not.toHaveBeenCalled();
    expect(instance.buttonEntity.attributes.animation__enter).toBeUndefined();
    expect(instance.buttonEntity.attributes.animation__click).toBeUndefined();

    // re-enabling restores normal activation
    instance.el.setAttribute('sxr-button', 'disabled', false);
    listeners.click[0]({});
    expect(clickAction).toHaveBeenCalledTimes(1);
    delete window.buttonCb;
  });

  // ---- flex-container justify modes --------------------------------------

  describe('flex justify-content distribution', () => {
    beforeEach(() => {
      global.MutationObserver = class { observe() {} disconnect() {} };
    });
    afterEach(() => { delete global.MutationObserver; });

    const flexData = (justifyContent, itemPadding = 0) => ({
      flexDirection: 'row', justifyContent, alignItems: 'center', itemPadding,
      opacity: 0, isTopContainer: false, panelColor: '#202127', panelRounded: 0.05, styles: {},
    });
    const child = (extra = {}) => {
      const node = makeEntity();
      const item = {width: 1, height: 0.5, margin: {x: 0, y: 0, z: 0, w: 0}, type: 'label'};
      node.getAttribute = jest.fn((name) => (name === 'sxr-item' ? item : (extra[name] === undefined ? null : extra[name])));
      return node;
    };
    const layoutX = (justify, children, itemPadding) => {
      const {instance} = createComponentInstance(
        'sxr-flex-container', components['sxr-flex-container'], flexData(justify, itemPadding),
        {
          getAttribute: jest.fn((name) => (name === 'sxr-item' ? {width: 4, height: 1} : null)),
          getChildEntities: jest.fn(() => children),
          parentNode: makeEntity(),
        }
      );
      instance.init();
      return children.map((node) => node.attributes.position && Number(node.attributes.position.split(' ')[0]));
    };

    test.each([
      ['space-between', [-1.5, 0, 1.5]],
      ['space-around', [-4 / 3, 0, 4 / 3]],
      ['space-evenly', [-1.25, 0, 1.25]],
      ['center', [-1, 0, 1]],
      ['end', [-0.5, 0.5, 1.5]],
    ])('%s', (justify, expected) => {
      const xs = layoutX(justify, [child(), child(), child()]);
      xs.forEach((x, i) => expect(x).toBeCloseTo(expected[i]));
    });

    test('item-padding is the minimum gap under space-between', () => {
      const xs = layoutX('spaceBetween', [child(), child()], 0.5);
      expect(xs[0]).toBeCloseTo(-1.5);
      expect(xs[1]).toBeCloseTo(1.5);
    });

    test('overflowing space-around centers the group', () => {
      const xs = layoutX('space-around', [child(), child(), child(), child(), child()]);
      expect(xs[0]).toBeCloseTo(-2);
      expect(xs[4]).toBeCloseTo(2);
    });

    test('hidden children take no space', () => {
      const hidden = child({visible: false});
      const xs = layoutX('space-between', [child(), hidden, child()]);
      expect(xs[0]).toBeCloseTo(-1.5);
      expect(xs[1]).toBeUndefined();
      expect(xs[2]).toBeCloseTo(1.5);
    });

    // container 4 x 1; returns [x, y] per child
    const layoutXY = (data, children) => {
      const {instance} = createComponentInstance(
        'sxr-flex-container', components['sxr-flex-container'],
        Object.assign(flexData('flexStart'), {alignItems: 'flexStart'}, data),
        {
          getAttribute: jest.fn((name) => (name === 'sxr-item' ? {width: 4, height: 1} : null)),
          getChildEntities: jest.fn(() => children),
          parentNode: makeEntity(),
        }
      );
      instance.init();
      return children.map((node) => node.attributes.position.split(' ').slice(0, 2).map(Number));
    };
    const expectPositions = (actual, expected) => {
      expect(actual).toHaveLength(expected.length);
      actual.forEach(([x, y], i) => {
        expect(x).toBeCloseTo(expected[i][0]);
        expect(y).toBeCloseTo(expected[i][1]);
      });
    };

    test('row wrap flows children onto a second line', () => {
      const kids = [child(), child(), child(), child(), child()];
      // 3 x 1 + 2 x 0.2 = 3.4 fits; a fourth (4.6) does not
      expectPositions(layoutXY({flexWrap: 'wrap', itemPadding: 0.2}, kids), [
        [-1.5, 0.25], [-0.3, 0.25], [0.9, 0.25],
        [-1.5, -0.45], [-0.3, -0.45],
      ]);
    });

    test('each wrapped line is justified on its own', () => {
      const kids = [child(), child(), child(), child(), child()];
      const positions = layoutXY({flexWrap: 'wrap', itemPadding: 0.2, justifyContent: 'center'}, kids);
      // line 1 extent 3.4 -> starts at 0.3; line 2 extent 2.2 -> starts at 0.9
      expect(positions[0][0]).toBeCloseTo(-1.2);
      expect(positions[3][0]).toBeCloseTo(-0.6);
      expect(positions[4][0]).toBeCloseTo(0.6);
    });

    test('column wrap starts a new column when the height is full', () => {
      expectPositions(layoutXY({flexWrap: 'wrap', flexDirection: 'column'}, [child(), child(), child()]), [
        [-1.5, 0.25], [-1.5, -0.25], [-0.5, 0.25],
      ]);
    });

    test('nowrap keeps overflowing children on one line', () => {
      const kids = [child(), child(), child(), child(), child()];
      const positions = layoutXY({itemPadding: 0.2}, kids);
      expect(new Set(positions.map((p) => p[1].toFixed(3))).size).toBe(1);
      expect(positions[4][0]).toBeCloseTo(-1.5 + 4 * 1.2);
    });
  });
});
