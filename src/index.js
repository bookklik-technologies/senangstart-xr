if (typeof AFRAME === 'undefined') {
    throw new Error('Component attempted to register before AFRAME was available.');
}

// Loading the bundle twice (e.g. a CDN tag plus a bundler import) would make
// AFRAME.registerComponent throw "already registered" and leave the page
// broken. Keep the first copy and skip the duplicate instead.
const alreadyLoaded = Boolean(AFRAME.components && AFRAME.components['sxr-item']);

if (alreadyLoaded) {
    // eslint-disable-next-line no-console
    if (typeof console !== 'undefined' && console.warn) {
        const loaded = typeof window !== 'undefined' && window.SXR && window.SXR.version;
        // eslint-disable-next-line no-console
        console.warn('[senangstart-xr] already registered' + (loaded ? ' (v' + loaded + ')' : '') +
            '; skipping duplicate load.');
    }
} else {
    require('./scripts/vars.js');
    require('./components/item.js');
    require('./components/bevelbox.js');
    require('./components/interactable.js');
    require('./components/flex-container.js');
    require('./components/label.js');
    require('./components/button.js');
    require('./components/icon-button.js');
    require('./components/icon-label-button.js');
    require('./components/toggle.js');
    require('./components/radio.js');
    require('./components/checkbox.js');
    require('./components/circle-loader.js');
    require('./components/progress-bar.js');
    require('./components/circle-timer.js');
    require('./components/slider.js');
    require('./components/vertical-slider.js');
    require('./components/input.js');
    require('./components/cursor.js');
    require('./components/rounded.js');
    require('./components/glass.js');
}
