/**
 * Public entry point. Note the constructor takes a concrete `transport`
 * instance rather than docs/12 §3's `{ transport: 'mock' }` string
 * shorthand — WearableClient (application layer) must not import a
 * concrete adapter itself, same rule enforced everywhere else in this
 * repo. The caller (a composition root, same role as
 * companion-app-native's App.tsx) builds the transport and injects it:
 *
 *   import { WearableClient } from '@wearables-poc/sdk'
 *   import { createBleTransportNative } from '@wearables-poc/sdk/src/adapters/BleTransportNative.js'
 *   const client = new WearableClient({ transport: createBleTransportNative() })
 *
 * Only one real Transport ships now — the mock (WebSocket, for the
 * since-removed Python firmware simulator and web app) and Web Bluetooth
 * transports were removed once nothing in the repo used them anymore;
 * see the journey log for why.
 */
export { WearableClient } from './application/WearableClient.js'
export { ConnectionError, PayloadTooLargeError, ProtocolDecodeError, TimeoutError } from './errors.js'
