const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // companion-core and sdk are both consumed as file: dependencies (real
  // symlinks under node_modules/@wearables-poc/...), the sdk shared with
  // companion-app too. Metro resolves through the symlinks for a build
  // either way, but its file watcher only follows projectRoot by default —
  // without watchFolders here, editing either package's source wouldn't
  // trigger Fast Refresh in this app, even though the bundled code is
  // correct.
  watchFolders: [path.resolve(__dirname, '../companion-core'), path.resolve(__dirname, '../sdk')],
  // Same "two React instances" problem the Jest config below documents in
  // full, verified there via a real test run (an "Invalid hook call" from
  // useLiveView.js) — Metro's default module resolution has the identical
  // root cause (companion-core is a symlinked sibling package, resolved by
  // its real path, not nested under this app's own node_modules), so it
  // needs the same forced single-instance fix. Unlike the Jest fix, this
  // one isn't verified against a real Metro bundle (no Xcode/Android build
  // possible in this environment) — but the reasoning is identical, not
  // speculative, and this is documented as the standard fix for exactly
  // this scenario in React Native's own linked-package guidance.
  resolver: {
    extraNodeModules: {
      react: path.resolve(__dirname, 'node_modules/react'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
