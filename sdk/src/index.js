/**
 * Public entry point. Note the constructor takes a concrete `transport`
 * instance rather than docs/12 §3's `{ transport: 'mock' }` string
 * shorthand — WearableClient (application layer) must not import
 * MockTransport (a concrete adapter) itself, same rule enforced everywhere
 * else in this repo. The caller (a composition root, same role as
 * companion-app's delivery/App.jsx) builds the transport and injects it:
 *
 *   import { WearableClient, createMockTransport } from '@wearables-poc/sdk'
 *   const client = new WearableClient({ transport: createMockTransport({ url: 'ws://localhost:8765' }) })
 */
export { WearableClient } from './application/WearableClient.js'
export { createMockTransport } from './adapters/MockTransport.js'
export { createBleTransport } from './adapters/BleTransport.js'
export { ConnectionError, PayloadTooLargeError, ProtocolDecodeError, TimeoutError } from './errors.js'
