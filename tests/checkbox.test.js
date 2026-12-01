/**
 * a-sxr-checkbox:
 * - click / keyboard toggles `checked` and emits change {checked, value}
 * - indeterminate shows a dash, reports aria-checked="mixed", and resolves
 *   to checked on activation
 * - disabled blocks activation, hover and keyboard
 * - programmatic `checked` changes are silent but update visuals/ARIA
 * - remove() releases listeners and owned entities
 */
const {
  createSXR, setupAFRAME, teardownAFRAME, createComponentInstance,
  stubCreateElement,
} = require('./helpers');

describe('a-sxr-checkbox', () => {
  let components;
  let primitives;
  let createElementSpy;
  let sxr;

  beforeAll(() => {
    ({components, primitives} = setupAFRAME(['sxr-checkbox']));
  });

  afterAll(() => {
    teardownAFRAME();
    delete global.SXR;
  });

  beforeEach(() => {
    sxr = createSXR();
    global.SXR = sxr.SXR;
    if (!components['sxr-checkbox']) {
      jest.isolateModules(() => require('../src/components/checkbox.js'));
    }
    createElementSpy = stubCreateElement({mock: true});
  });

  afterEach(() => {
    createElementSpy.mockRestore();
    delete window.checkboxCb;
  });

  const checkboxData = (overrides) => Object.assign({
    on: 'click', value: 'Terms', checked: false, indeterminate: false, disabled: false,
    fontSize: 0.2, fontFamily: 'f.ttf', fontColor: '#161618', borderColor: '#1B1B1F',
    backgroundColor: '#F1F5F9', hoverColor: '#0EA5E9', activeColor: '#2563EB',
    handleColor: '#F1F5F9',
  }, overrides);

  const initCheckbox = (overrides) => {
    const clickAction = jest.fn();
    window.checkboxCb = clickAction;
    const created = createComponentInstance(
      'sxr-checkbox', components['sxr-checkbox'], checkboxData(overrides),
      {
        getAttribute: jest.fn((name) => {
          if (name === 'sxr-item') return {width: 3, height: 0.6};
          if (name === 'sxr-interactable') return {clickAction: 'checkboxCb'};
          return null;
        }),
      }
    );
    created.instance.init();
    created.events = [];
    created.el.addEventListener('change', (evt) => created.events.push(evt.detail));
    created.clickAction = clickAction;
    return created;
  };

  test('registers role, tabindex and the primitive mappings', () => {
    const {el} = initCheckbox();
    expect(el.attributes.role).toBe('checkbox');
    expect(el.attributes.tabindex).toBe('0');
    expect(el.attributes['aria-checked']).toBe('false');
    const mappings = primitives['a-sxr-checkbox'].mappings;
    expect(mappings.checked).toBe('sxr-checkbox.checked');
    expect(mappings.indeterminate).toBe('sxr-checkbox.indeterminate');
    expect(mappings.disabled).toBe('sxr-checkbox.disabled');
  });

  test('click toggles, emits change and calls the callback', () => {
    const {instance, listeners, events, clickAction, el} = initCheckbox();
    listeners.click[0]({});
    expect(instance.data.checked).toBe(true);
    expect(el.attributes['aria-checked']).toBe('true');
    expect(sxr.createdIconEntities.map((o) => o.icon)).toEqual(['check']);
    listeners.click[0]({});
    expect(instance.data.checked).toBe(false);
    expect(events).toEqual([
      {checked: true, value: 'Terms'},
      {checked: false, value: 'Terms'},
    ]);
    expect(clickAction).toHaveBeenCalledTimes(2);
  });

  test('Enter / Space activate when focused', () => {
    const {el, instance, listeners} = initCheckbox();
    listeners.keyup[0]({key: ' ', preventDefault: jest.fn()});
    expect(instance.data.checked).toBe(true);
    listeners.keyup[0]({key: 'Enter', repeat: true, preventDefault: jest.fn()});
    expect(instance.data.checked).toBe(true);
    listeners.keyup[0]({key: 'a', preventDefault: jest.fn()});
    expect(el.attributes['aria-checked']).toBe('true');
  });

  test('indeterminate renders a dash, reports mixed, and resolves to checked', () => {
    const {el, instance, listeners, events} = initCheckbox({indeterminate: true});
    expect(el.attributes['aria-checked']).toBe('mixed');
    expect(sxr.createdIconEntities.map((o) => o.icon)).toEqual(['minus']);
    listeners.click[0]({});
    expect(instance.data).toMatchObject({checked: true, indeterminate: false});
    expect(el.attributes['aria-checked']).toBe('true');
    expect(events).toEqual([{checked: true, value: 'Terms'}]);
  });

  test('disabled ignores activation and hover', () => {
    const {el, instance, listeners, events, clickAction} = initCheckbox({disabled: true});
    const boxColorBefore = instance.box.attributes.rounded;
    listeners.mouseenter[0]();
    listeners.click[0]({});
    expect(instance.data.checked).toBe(false);
    expect(events).toEqual([]);
    expect(clickAction).not.toHaveBeenCalled();
    expect(instance.box.attributes.rounded).toBe(boxColorBefore);
    expect(el.attributes['aria-disabled']).toBe('true');
  });

  test('programmatic checked updates visuals silently', () => {
    const {el, instance, events} = initCheckbox();
    el.setAttribute('sxr-checkbox', 'checked', true);
    expect(instance.data.checked).toBe(true);
    expect(el.attributes['aria-checked']).toBe('true');
    expect(instance.box.attributes.rounded).toBe('#2563EB');
    expect(events).toEqual([]);
  });

  test('remove() releases listeners and owned entities', () => {
    const {instance, listeners} = initCheckbox({checked: true});
    instance.remove();
    expect(listeners.click).toHaveLength(0);
    expect(listeners.keyup).toHaveLength(0);
    expect(instance.border).toBeNull();
    expect(instance.textEntity).toBeNull();
  });
});
