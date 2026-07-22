#!/usr/bin/env node
/**
 * Standalone demo — the literal M3 demo criterion: the SDK's public API
 * working with zero app UI involved. Requires a running firmware simulator:
 *
 *   cd firmware-simulator && source .venv/bin/activate && python -m delivery.cli
 *   node sdk/examples/standalone-demo.js
 */
import { WearableClient, createMockTransport } from '../src/index.js'

const url = process.env.SIMULATOR_WS_URL || 'ws://localhost:8765'
const deviceId = process.env.SIM_DEVICE_ID || 'sim-device-001'

const transport = createMockTransport({ url })
const client = new WearableClient({ transport })

client.on('statusChange', (status) => console.log(`[status] ${status}`))
client.on('disconnected', () => console.log('[transport] disconnected'))
client.on('heartRate', (r) => console.log(`[heartRate] ${r.bpm} bpm (seq ${r.seq}, missed ${r.missedCount})`))
client.on('stepCount', (r) => console.log(`[stepCount] cumulative=${r.cumulative} delta=${r.delta} (missed ${r.missedCount})`))
client.on('batteryLevel', (r) => console.log(`[batteryLevel] ${r.percent}%${r.isLow ? ' (LOW)' : ''}`))

console.log(`Connecting to ${url} as ${deviceId}...`)
await client.connect(deviceId)
console.log('Connected. Streaming for 5 seconds...\n')

await new Promise((resolve) => setTimeout(resolve, 5000))

console.log('\nSending setPlaybackSpeed(10x) control command...')
const result = await client.sendControl('setPlaybackSpeed', { multiplier: 10 })
console.log(`[control response] success=${result.success} message="${result.message}"\n`)

await new Promise((resolve) => setTimeout(resolve, 5000))

console.log('\nDisconnecting...')
await client.disconnect()
console.log('Done.')
