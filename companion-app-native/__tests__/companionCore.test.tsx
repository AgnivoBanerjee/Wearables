/**
 * Smoke test proving @wearables-poc/companion-core actually resolves and
 * runs from this app, not just that npm created a symlink. useLiveView
 * itself needs real onReading/onStatusChange callbacks from a
 * DeviceConnection to do anything interesting — that's
 * BleTransportNative.js's job (not built yet) — so this only exercises
 * the reducer/batcher half directly, the same way companion-core's own
 * tests do, confirming the shared package works under React Native's
 * jest environment (Hermes/react-test-renderer), not just jsdom/Vite.
 */
import { initialLiveViewState, liveViewReducer, createReadingBatcher } from '@wearables-poc/companion-core';

test('liveViewReducer applies a heart_rate reading', () => {
  const next = liveViewReducer(initialLiveViewState, {
    type: 'reading-received',
    reading: { characteristic: 'heart_rate', value: 74, ts: '2026-01-01T00:00:00Z' },
  });
  expect(next.currentHr).toBe(74);
});

test('createReadingBatcher accumulates until flushed', () => {
  const batcher = createReadingBatcher();
  batcher.push({ characteristic: 'heart_rate', value: 70 });
  expect(batcher.flush()).toEqual([{ characteristic: 'heart_rate', value: 70 }]);
  expect(batcher.flush()).toEqual([]);
});
