<script setup lang="ts">
/**
 * Live code playground for SenangStart XR, powered by SenangWebs One
 * (https://github.com/a-hakim/senangwebs-one).
 *
 * The editor is loaded from the CDN on the client only (it needs `window`).
 * Each example is a complete HTML document in ./playground/. Examples load
 * `senangstart-xr.min.js` by a relative URL that resolves against the docs'
 * /demo/ folder (via SWO's `assetBaseURL`), so the playground always runs the
 * same bundle as the rest of the live demos.
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useData, withBase } from 'vitepress'

import hello from './playground/hello.html?raw'
import settings from './playground/settings.html?raw'
import sliders from './playground/sliders.html?raw'
import toolbar from './playground/toolbar.html?raw'
import liveUpdates from './playground/live-updates.html?raw'
import vrScene from './playground/vr-scene.html?raw'

const SWO_VERSION = '2.1.0'
const SWO_BASE = `https://cdn.jsdelivr.net/npm/senangwebs-one@${SWO_VERSION}/dist/`

interface Example {
  id: string
  code: string
  title: [string, string]
  summary: [string, string]
}

const examples: Example[] = [
  { id: 'hello', code: hello,
    title: ['Hello XR', 'Hello XR'],
    summary: ['A button and a label wired with an onclick callback.',
      'Butang dan label yang dihubungkan dengan panggil balik onclick.'] },
  { id: 'settings', code: settings,
    title: ['Settings panel', 'Panel tetapan'],
    summary: ['Toggles, a checkbox and radios reporting through one change listener.',
      'Suis, kotak semak dan butang radio yang dilaporkan melalui satu pendengar change.'] },
  { id: 'sliders', code: sliders,
    title: ['Sliders & meters', 'Peluncur & meter'],
    summary: ['A slider driving a progress bar and a circle loader with the input event.',
      'Peluncur yang menggerakkan bar kemajuan dan penunjuk bulatan melalui peristiwa input.'] },
  { id: 'toolbar', code: toolbar,
    title: ['Media toolbar', 'Bar alat media'],
    summary: ['Icon buttons in a nested row, toggle states and keyboard shortcuts.',
      'Butang ikon dalam baris bersarang, keadaan togol dan pintasan papan kekunci.'] },
  { id: 'live-updates', code: liveUpdates,
    title: ['Live updates & timer', 'Kemas kini langsung & pemasa'],
    summary: ['A circle timer with an expiry callback, plus colours changed at runtime.',
      'Pemasa bulatan dengan panggil balik tamat masa, serta warna yang ditukar semasa berjalan.'] },
  { id: 'vr-scene', code: vrScene,
    title: ['VR-ready scene', 'Adegan sedia VR'],
    summary: ['A full scene with a gaze cursor, controller lasers and a floating menu.',
      'Adegan lengkap dengan kursor pandangan, laser pengawal dan menu terapung.'] }
]

const { lang } = useData()
const ms = computed(() => lang.value === 'ms')
const t = (pair: [string, string]) => (ms.value ? pair[1] : pair[0])

const host = ref<HTMLElement | null>(null)
const editor = shallowRef<any>(null)
const current = ref(examples[0])
const status = ref<'loading' | 'ready' | 'error'>('loading')

let swoPromise: Promise<any> | null = null
function loadSwo(): Promise<any> {
  const w = window as any
  if (w.SWO) { return Promise.resolve(w.SWO) }
  if (swoPromise) { return swoPromise }
  swoPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-swo-css]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = SWO_BASE + 'swo.min.css'
      link.setAttribute('data-swo-css', '')
      document.head.appendChild(link)
    }
    const script = document.createElement('script')
    script.src = SWO_BASE + 'swo.min.js'
    script.async = true
    script.onload = () => (w.SWO ? resolve(w.SWO) : reject(new Error('SWO global missing')))
    script.onerror = () => { swoPromise = null; reject(new Error('Failed to load ' + script.src)) }
    document.head.appendChild(script)
  })
  return swoPromise
}

function select(example: Example) {
  current.value = example
  editor.value?.setCode(example.code)
  const url = new URL(window.location.href)
  url.searchParams.set('example', example.id)
  window.history.replaceState(window.history.state, '', url)
}

function reset() {
  editor.value?.setCode(current.value.code)
}

onMounted(async () => {
  const requested = new URLSearchParams(window.location.search).get('example')
  current.value = examples.find((example) => example.id === requested) ?? examples[0]
  try {
    const SWO = await loadSwo()
    if (!host.value) { return }
    editor.value = new SWO(host.value, {
      code: current.value.code,
      // relative URLs in the examples (senangstart-xr.min.js) resolve here
      assetBaseURL: new URL(withBase('/demo/'), window.location.href).href,
      layout: window.matchMedia('(max-width: 960px)').matches ? 'vertical' : 'horizontal',
      primaryColor: '#2563EB'
    })
    status.value = 'ready'
  } catch (error) {
    console.error(error)
    status.value = 'error'
  }
})

onBeforeUnmount(() => {
  editor.value?.destroy()
  editor.value = null
})
</script>

<template>
  <div class="xr-playground">
    <div class="xr-playground-examples" role="tablist" :aria-label="ms ? 'Contoh' : 'Examples'">
      <button
        v-for="example in examples"
        :key="example.id"
        type="button"
        role="tab"
        class="xr-playground-tab"
        :class="{ active: example.id === current.id }"
        :aria-selected="example.id === current.id"
        @click="select(example)"
      >{{ t(example.title) }}</button>
    </div>

    <div class="xr-playground-bar">
      <p>{{ t(current.summary) }}</p>
      <button type="button" class="xr-playground-reset" :disabled="status !== 'ready'" @click="reset">
        {{ ms ? 'Set semula kod' : 'Reset code' }}
      </button>
    </div>

    <div class="xr-playground-editor">
      <div ref="host" class="xr-playground-host"></div>
      <div v-if="status !== 'ready'" class="xr-playground-state">
        <template v-if="status === 'loading'">{{ ms ? 'Memuatkan editor…' : 'Loading editor…' }}</template>
        <template v-else>
          {{ ms
            ? 'Editor tidak dapat dimuatkan. Semak sambungan rangkaian anda dan muat semula halaman.'
            : 'The editor could not be loaded. Check your network connection and reload the page.' }}
        </template>
      </div>
    </div>
  </div>
</template>
