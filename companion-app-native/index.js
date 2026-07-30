/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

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
