/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

// Hermes has no global TextDecoder -- the exact same gap that once broke
// protocol.js's hand-rolled Control Point response decoding on-device
// (docs/15_BLE_SDK_Deep_Dive.html §11), except this time it's protobufjs
// itself: sdk/src/adapters/control.pb.js imports "protobufjs/minimal.js",
// whose util/utf8.js unconditionally runs `new TextDecoder(...)` at
// MODULE LOAD TIME (not lazily, no feature-detection) -- so without this
// polyfill, merely importing the SDK would throw a ReferenceError before
// this app's UI ever renders, not just when a Control Point response
// arrives. Caught by reading protobufjs's own source before shipping,
// not by a live crash this time. protobufjs only actually calls
// decoder.decode() for strings >=64 bytes (its own TEXT_DECODER_MIN_LENGTH
// constant) -- every real message this protocol sends is under 11 bytes
// (proto/control.options) -- so this class exists purely to satisfy
// `new TextDecoder(...)` not throwing; its decode() logic is included
// anyway, for correctness rather than trusting it's provably unreachable.
if (typeof global.TextDecoder === 'undefined') {
  global.TextDecoder = class TextDecoder {
    constructor() {}
    decode(input) {
      const bytes = input instanceof Uint8Array ? input : new Uint8Array(input ?? []);
      let result = '';
      let i = 0;
      while (i < bytes.length) {
        const b1 = bytes[i++];
        if (b1 < 0x80) {
          result += String.fromCharCode(b1);
        } else if ((b1 & 0xe0) === 0xc0 && i < bytes.length) {
          const b2 = bytes[i++];
          result += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
        } else if ((b1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
          const b2 = bytes[i++];
          const b3 = bytes[i++];
          result += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
        } else if ((b1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
          const b2 = bytes[i++];
          const b3 = bytes[i++];
          const b4 = bytes[i++];
          const codepoint = ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
          result += String.fromCodePoint(codepoint);
        } else {
          result += '�';
        }
      }
      return result;
    }
  };
}

// Suppresses the native "Downloading JS bundle NN%..." banner Metro's dev
// client shows while a fresh bundle loads. Standard, widely-used technique
// (patching the underlying native module directly, not just its JS
// wrapper in Libraries/Utilities/DevLoadingView.js, since every dev-mode
// bundle-progress codepath funnels through these two calls regardless of
// which higher-level caller triggers it) -- purely cosmetic for a live
// demo, __DEV__-gated so it can never affect a release build (which never
// shows this banner in the first place, since it only appears when
// loading from the Metro packager).
if (__DEV__) {
  const NativeDevLoadingView = require('react-native/Libraries/Utilities/NativeDevLoadingView').default;
  if (NativeDevLoadingView) {
    NativeDevLoadingView.showMessage = () => {};
    NativeDevLoadingView.hide = () => {};
  }
}

AppRegistry.registerComponent(appName, () => App);
