/**
 * Public entry point. companion-core holds the companion app's domain and
 * application layers — the view-state reducer, the reading batcher, and
 * the useLiveView use-case hook — factored out once it became clear these
 * are plain JS/React-hook logic with zero DOM dependency, so they're
 * framework-agnostic by construction rather than tied to any one
 * renderer. companion-app-native/ is the sole consumer today; an earlier
 * plain-web companion app (react-dom based) shared this same code
 * byte-identically until it was removed in the 2026-07-31 compaction pass,
 * once the real-hardware chain fully replaced the mocked one it demoed
 * against. Unlike firmware/SDK's cross-language protocol duplication
 * (docs/09 §8), sharing this code was never a hard requirement — same
 * language, same React reconciler, just a different renderer, so there
 * was never a language boundary forcing two independent implementations.
 *
 * Each app's own delivery/ layer stays entirely its own, and each app's
 * own adapters/ implement ./application/ports.js however fits its
 * platform — companion-app-native/ via native BLE
 * (adapters/nativeDeviceConnection.js).
 */
export { useLiveView } from './application/useLiveView.js'
export { initialLiveViewState, liveViewReducer } from './domain/liveViewState.js'
export { createReadingBatcher } from './domain/readingBatcher.js'
