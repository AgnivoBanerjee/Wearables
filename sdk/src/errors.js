/**
 * Typed errors — per docs/12_Technical_PRD_SDK.md §3: "errors are typed,
 * not thrown strings," so a consumer can distinguish failure modes
 * (`instanceof`) instead of parsing a message.
 */

export class ConnectionError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ConnectionError'
  }
}

export class TimeoutError extends Error {
  constructor(message) {
    super(message)
    this.name = 'TimeoutError'
  }
}

export class ProtocolDecodeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ProtocolDecodeError'
  }
}

export class PayloadTooLargeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'PayloadTooLargeError'
  }
}
