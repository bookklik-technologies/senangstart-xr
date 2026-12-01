'use strict';

// Loads every documentation component preview (docs/public/demo/preview.html
// ?c=<component>) in Chromium, fails on page errors or variants that never
// initialize, and writes a screenshot per component to artifacts/previews/.
// Requires `npm run sync-docs-demo` (copies dist/ into docs/public/demo) and
// playwright (installed ad hoc in CI, like check:browser).
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');
const {chromium} = require('playwright');

const root = path.resolve(__dirname, '..');
const demoDir = path.join(root, 'docs/public/demo');
const aframeFile = path.join(path.dirname(require.resolve('aframe')), 'aframe-master.min.js');
const output = path.join(root, 'artifacts/previews');
fs.mkdirSync(output, {recursive: true});

// the preview page lists its components in a VARIANTS object literal
const html = fs.readFileSync(path.join(demoDir, 'preview.html'), 'utf8');
const variantsBlock = html.slice(html.indexOf('const VARIANTS = {'), html.indexOf('// default sizes per component'));
const components = Array.from(variantsBlock.matchAll(/^ {6}'([a-z-]+)': \[/gm), match => match[1]);
assert(components.length >= 15, 'preview components found: ' + components.join(', '));

// Real pointer input through A-Frame's mouse cursor: project a variant's
// local point to page pixels, then press / move / release the mouse.
const screenPoint = (page, index, localX, localY) => page.evaluate(([i, x, y]) => {
    const el = document.querySelectorAll('.sxr-preview-variant')[i];
    const scene = document.querySelector('a-scene');
    scene.object3D.updateMatrixWorld(true);
    const point = el.object3D.localToWorld(new AFRAME.THREE.Vector3(x, y, 0)).project(scene.camera);
    const rect = scene.canvas.getBoundingClientRect();
    return {x: rect.left + (point.x + 1) / 2 * rect.width, y: rect.top + (1 - point.y) / 2 * rect.height};
}, [index, localX, localY]);
const readout = page => page.evaluate(() => document.getElementById('readout').textContent);
const settle = page => page.waitForTimeout(250);
// hover first, like a real pointer: the cursor raycasts on mousemove + tick
const clickAt = async (page, p) => {
    await page.mouse.move(p.x, p.y);
    await settle(page);
    await page.mouse.click(p.x, p.y);
    await settle(page);
};

const INTERACTIONS = {
    // clicking the toggle-mode button flips it and reports the change
    async button(page) {
        const p = await screenPoint(page, 3, 0, 0);
        await clickAt(page, p);
        assert.match(await readout(page), /change \{ toggleState: true \}/);
    },
    async checkbox(page) {
        const p = await screenPoint(page, 0, -0.65, 0);
        await clickAt(page, p);
        assert.match(await readout(page), /change \{ checked: true/);
    },
    // press on the 0..10 slider, drag to the far right, release
    async slider(page) {
        const start = await screenPoint(page, 1, -0.5, 0);
        const end = await screenPoint(page, 1, 3, 0);
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await settle(page);
        for (let step = 1; step <= 8; step++) {
            await page.mouse.move(start.x + (end.x - start.x) * step / 8, start.y);
            await page.waitForTimeout(40);
        }
        await page.mouse.up();
        await settle(page);
        assert.match(await readout(page), /change \{ percent: 1, value: 10, source: "pointer" \}/);
        const percent = await page.evaluate(() =>
            document.querySelectorAll('.sxr-preview-variant')[1].components['sxr-slider'].data.percent);
        assert.equal(percent, 1, 'dragged past the end clamps to max');
    },
};

const DEMOS = ['controls', 'layout', 'values'];

// Runs in the page: world-space rectangles of the top-level panels in #stage
// and of their sxr-item children (all demo panels face the camera, unrotated).
function measureLayout() {
    const problems = [];
    const rect = el => {
        const item = el.getAttribute('sxr-item');
        const p = el.object3D.getWorldPosition(new AFRAME.THREE.Vector3());
        return {x0: p.x - item.width / 2, x1: p.x + item.width / 2, y0: p.y - item.height / 2, y1: p.y + item.height / 2};
    };
    const name = el => el.id || el.getAttribute('value') || el.getAttribute('icon') || el.tagName.toLowerCase();
    const eps = 0.005;
    document.querySelector('a-scene').object3D.updateMatrixWorld(true);
    // top-level panels: flex containers not nested in another container
    const panels = Array.from(document.querySelectorAll('a-sxr-flex-container'))
        .filter(el => !el.parentElement.closest('a-sxr-flex-container'));
    if (!panels.length) problems.push('no panels found');
    panels.forEach((panel, i) => {
        const outer = rect(panel);
        panels.slice(i + 1).forEach(other => {
            const r = rect(other);
            if (outer.x0 < r.x1 - eps && r.x0 < outer.x1 - eps && outer.y0 < r.y1 - eps && r.y0 < outer.y1 - eps) {
                problems.push(`panels overlap: ${name(panel)} / ${name(other)}`);
            }
        });
        panel.getChildEntities().forEach(child => {
            if (!child.getAttribute('sxr-item') || child.getAttribute('visible') === false) return;
            const r = rect(child);
            if (r.x0 < outer.x0 - eps || r.x1 > outer.x1 + eps || r.y0 < outer.y0 - eps || r.y1 > outer.y1 + eps) {
                problems.push(`"${name(child)}" sticks out of its panel`);
            }
        });
    });
    return problems;
}

const types = {'.html': 'text/html', '.js': 'application/javascript', '.ttf': 'font/ttf', '.woff2': 'font/woff2'};
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.join(demoDir, path.normalize(url.pathname).replace(/^[/\\]+/, ''));
    if (!file.startsWith(demoDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end();
        return;
    }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    let browser;
    const failures = [];
    try {
        browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
        for (const component of components) {
            const page = await browser.newPage({viewport: {width: 720, height: 380}});
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
            // serve A-Frame locally instead of the CDN the docs page uses
            await page.route('https://aframe.io/**', route => route.fulfill({
                contentType: 'application/javascript', body: fs.readFileSync(aframeFile, 'utf8'),
            }));
            await page.goto(`${base}/preview.html?c=${component}`);
            try {
                await page.waitForFunction(() => {
                    const variants = Array.from(document.querySelectorAll('.sxr-preview-variant'));
                    return variants.length > 0 && variants.every(el => el.hasLoaded);
                }, null, {timeout: 20000});
                // let fonts, icons and layout settle before the screenshot
                await page.waitForTimeout(1200);
                const count = await page.evaluate(() => document.querySelectorAll('.sxr-preview-variant').length);
                const expected = (variantsBlock.split(`'${component}': [`)[1].split('],')[0].match(/\{tag:/g) || []).length;
                if (count !== expected) errors.push(`rendered ${count} of ${expected} variants`);
            } catch (error) {
                errors.push(error.message.split('\n')[0]);
            }
            if (!errors.length && INTERACTIONS[component]) {
                try {
                    await INTERACTIONS[component](page);
                } catch (error) {
                    errors.push('interaction: ' + error.message.split('\n')[0]);
                }
            }
            await page.screenshot({path: path.join(output, `${component}.png`)});
            if (errors.length) failures.push(`${component}: ${errors.join(' | ')}`);
            await page.close();
        }
        // The hand-built demo scenes: no errors, panels never overlap, and
        // every widget stays inside its panel (catches layouts drifting).
        for (const demo of DEMOS) {
            const page = await browser.newPage({viewport: {width: 720, height: 420}});
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
            await page.route('https://aframe.io/**', route => route.fulfill({
                contentType: 'application/javascript', body: fs.readFileSync(aframeFile, 'utf8'),
            }));
            await page.goto(`${base}/${demo}.html`);
            try {
                await page.waitForFunction(() => document.querySelector('a-scene') && document.querySelector('a-scene').hasLoaded,
                    null, {timeout: 20000});
                await page.waitForTimeout(1500);
                errors.push(...await page.evaluate(measureLayout));
            } catch (error) {
                errors.push(error.message.split('\n')[0]);
            }
            await page.screenshot({path: path.join(output, `demo-${demo}.png`)});
            if (errors.length) failures.push(`${demo}.html: ${errors.join(' | ')}`);
            await page.close();
        }
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
    assert.deepEqual(failures, [], 'every preview renders without errors');
    console.log(`PASS: ${components.length} component previews and ${DEMOS.length} demo scenes render cleanly (screenshots in artifacts/previews)`);
})().catch(error => { console.error(error); process.exitCode = 1; });
