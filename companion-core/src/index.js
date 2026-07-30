/**
 * Public entry point. companion-core holds the companion app's domain and
 * application layers — the view-state reducer, the reading batcher, and
 * the useLiveView use-case hook — factored out once it became clear these
 * are plain JS/React-hook logic with zero DOM dependency, so they run
 * byte-identical under react-dom (companion-app/) and React Native
 * (companion-app-native/). This is a genuinely shared-code situation,
 * unlike firmware/SDK's cross-language protocol duplication (docs/09 §8)
 * — same language, same React reconciler, just a different renderer, so
 * there's no language boundary forcing two independent implementations.
 *
 * Each app's own delivery/ layer stays entirely its own — React DOM
 * components for the web app, React Native components for the native
 * app — and each app's own adapters/ implement ./application/ports.js
 * however fits its platform (WebSocket/Web Bluetooth vs. native BLE).
 */
export { useLiveView } from './application/useLiveView.js'
export { initialLiveViewState, liveViewReducer } from './domain/liveViewState.js'
export { createReadingBatcher } from './domain/readingBatcher.js'
