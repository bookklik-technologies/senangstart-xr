/**
 * Docs previews: every component page (English and Malay) embeds a live
 * preview of the component, and the preview page defines several distinct
 * configurations for it, using only real primitives and attributes.
 */
const fs = require('fs');
const path = require('path');

const DOCS = path.join(__dirname, '..', 'docs');
const PREVIEW = path.join(DOCS, 'public', 'demo', 'preview.html');
// pages without a visual of their own
const NO_PREVIEW = ['index.md', 'item.md'];

const pages = fs.readdirSync(path.join(DOCS, 'components'))
  .filter((file) => file.endsWith('.md') && !NO_PREVIEW.includes(file))
  .map((file) => file.replace(/\.md$/, ''));

// evaluate the VARIANTS / SIZES literals from the preview page
const html = fs.readFileSync(PREVIEW, 'utf8');
const literal = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
const {VARIANTS, SIZES} = new Function(
  'const LABEL = "a-sxr-label";' +
  literal('const VARIANTS = {', '// default sizes per component') +
  literal('const SIZES = {', '// light cards') +
  'return {VARIANTS, SIZES};'
)();

describe('component previews in the docs', () => {
  const primitives = {};

  beforeAll(() => {
    global.AFRAME = {
      get THREE() { return global.THREE; },
      registerComponent: () => {},
      registerPrimitive: (name, definition) => { primitives[name] = definition; },
      components: {},
      utils: {entity: {setComponentProperty: () => {}}},
    };
    jest.isolateModules(() => {
      require('../src/scripts/vars.js');
      global.SXR = global.window.SXR;
      require('../src/index.js');
    });
  });

  afterAll(() => {
    delete global.AFRAME;
    delete global.SXR;
  });

  test.each(pages)('%s page embeds its preview (en + ms)', (page) => {
    ['components', 'ms/components'].forEach((dir) => {
      const text = fs.readFileSync(path.join(DOCS, dir, `${page}.md`), 'utf8');
      expect(text).toContain(`src="/demo/preview.html?c=${page}"`);
    });
  });

  test.each(pages)('%s preview shows several distinct configurations', (page) => {
    const variants = VARIANTS[page];
    expect(variants).toBeDefined();
    expect(SIZES[page]).toBeDefined();
    expect(variants.length).toBeGreaterThanOrEqual(3);
    const signatures = variants.map((v) => JSON.stringify(v.attrs) + (v.animate || ''));
    expect(new Set(signatures).size).toBe(variants.length);
  });

  test.each(pages)('%s preview uses registered primitives and mapped attributes', (page) => {
    const problems = [];
    VARIANTS[page].forEach((variant) => {
      const primitive = primitives[variant.tag];
      if (!primitive) {
        problems.push(`${variant.tag} is not a registered primitive`);
        return;
      }
      Object.keys(variant.attrs).forEach((attribute) => {
        if (!primitive.mappings[attribute]) {
          problems.push(`${variant.tag}: "${attribute}" is not a mapped attribute`);
        }
      });
    });
    expect(problems).toEqual([]);
  });
});
