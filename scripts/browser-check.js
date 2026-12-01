'use strict';

// CI integration runner. Local interactive auditing uses the requested Browser.
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');
const {chromium} = require('playwright');
const aframeDist = path.dirname(require.resolve('aframe'));
const aframePackage = JSON.parse(fs.readFileSync(path.join(aframeDist, '..', 'package.json'), 'utf8'));
if (process.env.SXR_AFRAME) assert.equal(aframePackage.version, process.env.SXR_AFRAME, 'installed A-Frame package matches matrix');
const root = path.resolve(__dirname, '..');
const bundle = process.env.SXR_BUNDLE || 'senangstart-xr.min.js';
assert(['senangstart-xr.js', 'senangstart-xr.min.js'].includes(bundle));
const output = path.join(root, 'artifacts/browser');
fs.mkdirSync(output, {recursive: true});
const html = fs.readFileSync(path.join(__dirname, 'fixtures/aframe.html'), 'utf8').replaceAll('__BUNDLE__', bundle);
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html');
        res.end(html);
        return;
    }
    if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    const files = {
        '/aframe.js': path.join(aframeDist, 'aframe-master.min.js'),
        ['/dist/' + bundle]: path.join(root, 'dist', bundle),
        '/dist/Outfit-Regular.ttf': path.join(root, 'dist/Outfit-Regular.ttf'),
    };
    const file = files[url.pathname];
    if (!file || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', file.endsWith('.ttf') ? 'font/ttf' : 'application/javascript');
    res.end(fs.readFileSync(file));
});

(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    const errors = [];
    try {
        browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
        const page = await browser.newPage({viewport: {width: 1280, height: 900}});
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
        page.on('requestfailed', request => errors.push(request.url() + ': ' + request.failure().errorText));
        page.on('response', response => { if (response.status() >= 400) errors.push(response.url() + ': ' + response.status()); });
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForFunction(() => document.querySelector('a-scene')?.hasLoaded && document.querySelector('#slider')?.components['sxr-slider']);
        await page.screenshot({path: path.join(output, '01-initial.png')});
        const report = await page.evaluate(async () => {
            const checks = [];
            const check = (condition, name) => { if (!condition) throw new Error(name); checks.push(name); };
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
            // A-Frame primitive mappings update through MutationObserver callbacks.
            // Poll component state so assertions wait for those asynchronous updates.
            const checkEventually = async (condition, name) => {
                const deadline = Date.now() + 5000;
                while (!condition() && Date.now() < deadline) await wait(10);
                check(condition(), name);
            };
            const loaded = el => el.hasLoaded ? Promise.resolve() : new Promise(resolve => el.addEventListener('loaded', resolve, {once: true}));
            const scene = document.querySelector('a-scene');
            await SXR.registerFontFile(SXR.fonts.default);
            check(Boolean(SXR.fonts.registered[SXR.fonts.default]), 'packaged default font loads');
            const container = document.querySelector('#layout');
            const first = document.querySelector('#first');
            check(container.components['sxr-flex-container'].data.fontColor === '#ff0000', 'primitive style mapping is parsed');
            await checkEventually(() => first.components['sxr-label'].data.fontColor === '#ff0000', 'initial inherited color');
            container.setAttribute('font-color', '#00ff00');
            await checkEventually(() => first.components['sxr-label'].data.fontColor === '#00ff00', 'inherited colors update');
            first.setAttribute('font-color', '#0000ff');
            await checkEventually(() => first.components['sxr-label'].data.fontColor === '#0000ff', 'authored child color is applied');
            container.setAttribute('font-color', '#ffffff');
            const second = document.querySelector('#second');
            await checkEventually(() => second.components['sxr-label'].data.fontColor === '#ffffff', 'inherited sibling colors update');
            check(first.components['sxr-label'].data.fontColor === '#0000ff', 'authored child color is preserved');
            container.setAttribute('height', 4);
            await wait(300);
            check(Math.abs(first.object3D.position.y - 1.75) < 0.001, 'row edge uses half child height after resize');
            const previousX = second.object3D.position.x;
            first.setAttribute('width', 2);
            await wait(300);
            check(second.object3D.position.x > previousX, 'child resize relayouts siblings');
            const slider = document.querySelector('#slider');
            slider.setAttribute('width', 4);
            await wait(300);
            const horizontal = slider.components['sxr-slider'];
            check(horizontal.sliderActiveBar.getAttribute('geometry').width === 1.75, 'resized slider bar matches track');
            slider.object3D.rotation.z = Math.PI / 2;
            slider.object3D.scale.set(2, 2, 2);
            scene.object3D.updateMatrixWorld(true);
            const hit = slider.object3D.localToWorld(new AFRAME.THREE.Vector3(0.875, 0, 0));
            const originalHit = hit.clone();
            slider.emit('click', {intersection: {point: hit}});
            check(Math.abs(horizontal.data.percent - 0.75) < 0.001 && hit.equals(originalHit), 'transformed slider uses a copied hit point');
            const vertical = document.querySelector('#vertical');
            vertical.setAttribute('height', 4);
            await wait(300);
            const verticalComponent = vertical.components['sxr-vertical-slider'];
            vertical.dispatchEvent(new KeyboardEvent('keyup', {key: 'End', bubbles: true}));
            check(window.verticalValue === 1, 'vertical keyboard callback remains percent-only');
            scene.object3D.updateMatrixWorld(true);
            vertical.emit('click', {intersection: {point: vertical.object3D.localToWorld(new AFRAME.THREE.Vector3(0, 0, 0))}});
            check(Math.abs(verticalComponent.data.percent - 0.5) < 0.001, 'vertical hit math after resize');
            const input = document.querySelector('#input');
            input.focus();
            input.dispatchEvent(new KeyboardEvent('keyup', {key: 'Enter', bubbles: true}));
            const field = input.components['sxr-input'].nativeField;
            check(document.activeElement === field && field.getAttribute('aria-hidden') !== 'true', 'keyboard focuses accessible native editor');
            field.value = 'Typed value';
            field.dispatchEvent(new Event('input'));
            check(input.components['sxr-input'].data.value === 'Typed value', 'native text synchronizes');
            input.setAttribute('native-editing', false);
            await checkEventually(() => !field.isConnected && !input.components['sxr-input'].nativeField, 'disabling native editing disposes field');
            for (const id of ['toggle', 'radio']) {
                const el = document.getElementById(id);
                const mesh = el.getObject3D('mesh');
                check(mesh.material.transparent && mesh.material.opacity === 0 && !mesh.material.depthWrite,
                    id + ' hit target is invisible and does not write depth');
                el.setAttribute('width', 3);
                await wait(300);
                check(el.getAttribute('geometry').width === 3, id + ' hit area spans the resized row');
                scene.object3D.updateMatrixWorld(true);
                const origin = el.object3D.localToWorld(new AFRAME.THREE.Vector3(1.25, 0, 1));
                const direction = new AFRAME.THREE.Vector3(0, 0, -1).transformDirection(el.object3D.matrixWorld);
                const ray = new AFRAME.THREE.Raycaster(origin, direction);
                check(ray.intersectObject(mesh, false).length > 0, id + ' transparent label area remains raycastable');
                el.emit('click');
                check(!el.components['sxr-' + id].data.checked, id + ' respects disabled state');
            }
            // ---- library-level stability ----
            check(typeof SXR.version === 'string' && SXR.version.length > 0, 'SXR.version is exposed');
            // ---- radio groups span parents and work with primitives ----
            const radioA = document.querySelector('#radioA');
            const radioB = document.querySelector('#radioB');
            const radioChanges = [];
            radioA.addEventListener('change', e => radioChanges.push(e.detail.value));
            radioB.addEventListener('change', e => radioChanges.push(e.detail.value));
            radioA.emit('click');
            await checkEventually(() => radioA.components['sxr-radio'].data.checked, 'radio A selects');
            radioB.emit('click');
            await checkEventually(() => radioB.components['sxr-radio'].data.checked && !radioA.components['sxr-radio'].data.checked,
                'primitive radios in one group are exclusive across parents');
            check(radioChanges.join(',') === 'A,B', 'radios emit change with their value');
            // ---- slider drag through a real raycaster ----
            const dragSlider = document.querySelector('#dragSlider');
            const dragComponent = dragSlider.components['sxr-slider'];
            const dragCursor = document.querySelector('#dragCursor');
            const sliderEvents = [];
            dragSlider.addEventListener('input', e => sliderEvents.push(['input', e.detail.value]));
            dragSlider.addEventListener('change', e => sliderEvents.push(['change', e.detail.value]));
            scene.object3D.updateMatrixWorld(true);
            // track is 3 - 2 * 0.25 = 2.5 wide: value v sits at x = -1.25 + v * 0.25
            const atValue = v => dragSlider.object3D.localToWorld(new AFRAME.THREE.Vector3(-1.25 + v * 0.25, 0, 0));
            const aimCursor = point => { dragCursor.object3D.position.set(point.x, point.y, point.z + 1); };
            const startPoint = atValue(2);
            aimCursor(startPoint);
            dragSlider.emit('mousedown', {cursorEl: dragCursor, intersection: {point: startPoint}});
            check(dragComponent.getValue() === 2, 'mousedown jumps to the pressed value');
            aimCursor(atValue(7.9));
            await checkEventually(() => dragComponent.getValue() === 8, 'drag follows the cursor ray and snaps to step');
            dragCursor.object3D.position.x += 10;
            await checkEventually(() => dragComponent.getValue() === 10, 'drag past the track end clamps to max');
            check(!sliderEvents.some(e => e[0] === 'change'), 'no change event mid-drag');
            dragCursor.emit('mouseup');
            const sliderChanges = sliderEvents.filter(e => e[0] === 'change');
            check(sliderChanges.length === 1 && sliderChanges[0][1] === 10, 'release commits one change event');
            check(sliderEvents.some(e => e[0] === 'input' && e[1] === 8), 'input events stream during drag');
            check(dragSlider.getAttribute('aria-valuenow') === '10' && dragSlider.getAttribute('aria-valuemax') === '10', 'aria reflects the range value');
            dragCursor.object3D.position.x -= 20;
            await wait(100);
            check(dragComponent.getValue() === 10, 'drag ends on release');
            dragSlider.setAttribute('percent', 0);
            await checkEventually(() => dragComponent.data.percent === 0 && dragComponent.getValue() === 0,
                'programmatic percent applies after user interaction');
            check(sliderEvents.filter(e => e[0] === 'change').length === 1, 'programmatic changes emit no change event');
            // ---- disabled widgets ----
            const disabledButton = document.querySelector('#disabledButton');
            const buttonComponent = disabledButton.components['sxr-button'];
            let buttonChanges = 0;
            disabledButton.addEventListener('change', () => { buttonChanges += 1; });
            const dimmedMaterials = () => {
                let count = 0;
                disabledButton.object3D.traverse(node => {
                    if (node.material && node.material.userData && node.material.userData.sxrDimmed) count += 1;
                });
                return count;
            };
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            disabledButton.emit('click');
            check(buttonChanges === 0 && !buttonComponent.data.toggleState, 'disabled button ignores activation');
            check(dimmedMaterials() > 0 && disabledButton.getAttribute('aria-disabled') === 'true', 'disabled button is dimmed and announced');
            disabledButton.setAttribute('disabled', false);
            await checkEventually(() => !buttonComponent.data.disabled, 'button re-enables');
            check(dimmedMaterials() === 0, 're-enabled button restores its materials');
            disabledButton.emit('click');
            check(buttonChanges === 1 && buttonComponent.data.toggleState, 'toggle button emits change');
            // ---- flex space-between and hidden children ----
            const xOf = id => document.getElementById(id).object3D.position.x;
            await checkEventually(() => Math.abs(xOf('sp1') + 1.5) < 0.001 && Math.abs(xOf('sp2')) < 0.001 && Math.abs(xOf('sp3') - 1.5) < 0.001,
                'space-between distributes free space and skips hidden children');
            document.getElementById('spHidden').setAttribute('visible', true);
            await checkEventually(() => Math.abs(xOf('sp1') + 1.5) < 0.001 && Math.abs(xOf('spHidden') - 0.5) < 0.001 && Math.abs(xOf('sp3') - 1.5) < 0.001,
                'showing a child relayouts the container');
            // ---- flex wrap ----
            const yOf = id => document.getElementById(id).object3D.position.y;
            await checkEventually(() => Math.abs(yOf('w1') - yOf('w2')) < 0.001 && Math.abs(yOf('w3') - (yOf('w1') - 0.6)) < 0.001
                && Math.abs(xOf('w3') - xOf('w1')) < 0.001, 'flex-wrap moves the overflowing child to a new line');
            // ---- checkbox ----
            const checkbox = document.querySelector('#checkbox');
            const checkboxComponent = checkbox.components['sxr-checkbox'];
            const checkboxChanges = [];
            checkbox.addEventListener('change', e => checkboxChanges.push(e.detail.checked));
            check(checkbox.getAttribute('aria-checked') === 'mixed' && checkbox.getAttribute('role') === 'checkbox', 'checkbox starts indeterminate');
            checkbox.emit('click');
            check(checkboxComponent.data.checked && !checkboxComponent.data.indeterminate && checkbox.getAttribute('aria-checked') === 'true',
                'activating an indeterminate checkbox checks it');
            check(checkboxComponent.markEntity && checkboxComponent.markEntity.getAttribute('visible') !== false, 'check mark is shown');
            checkbox.dispatchEvent(new KeyboardEvent('keyup', {key: ' ', bubbles: true}));
            check(!checkboxComponent.data.checked && checkboxChanges.join(',') === 'true,false', 'keyboard toggles and emits change');
            checkbox.setAttribute('disabled', true);
            await checkEventually(() => checkboxComponent.data.disabled, 'checkbox disables');
            checkbox.emit('click');
            check(!checkboxComponent.data.checked && checkboxChanges.length === 2, 'disabled checkbox ignores activation');
            // Check both ordinary-entity use and component-only removal.
            const counts = [];
            for (let round = 0; round < 12; round++) {
                for (const name of ['sxr-slider', 'sxr-vertical-slider', 'sxr-button', 'sxr-input', 'sxr-checkbox']) {
                    const el = document.createElement('a-entity');
                    el.setAttribute(name, '');
                    scene.appendChild(el);
                    await loaded(el);
                    el.removeAttribute(name);
                    check(el.children.length === 0, name + ' removes owned children');
                    el.remove();
                }
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                counts.push({...scene.renderer.info.memory});
            }
            const tail = counts.slice(6);
            check(tail.at(-1).geometries <= tail[0].geometries + 2 && tail.at(-1).textures <= tail[0].textures + 2, 'renderer resources stabilize after warm-up');
            return {aframeRuntime: AFRAME.version, checks, resourceCounts: counts};
        });
        // Patch releases can retain the previous runtime version in their bundle.
        // Validate the installed package above and record both versions for diagnosis.
        report.aframe = aframePackage.version;
        await page.screenshot({path: path.join(output, '02-after-interactions.png')});
        fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({...report, bundle, errors}, null, 2));
        assert.deepEqual(errors, [], 'no browser errors or missing assets');
        console.log(`PASS: A-Frame ${report.aframe}, ${bundle}, ${report.checks.length} integration checks`);
    } catch (error) {
        fs.writeFileSync(path.join(output, 'failure.txt'), [error.stack, ...errors].join('\n'));
        throw error;
    } finally {
        if (browser) await browser.close();
        await new Promise(resolve => server.close(resolve));
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
