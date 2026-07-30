module.exports = {
  preset: '@react-native/jest-preset',
  // react-native-ble-manager (unlike the react-native-ble-plx adapter this
  // replaced) ships compiled CJS ("main": "dist/cjs/index.js") -- Jest's
  // default transformIgnorePatterns (from @react-native/jest-preset) can
  // require() it straight out of node_modules with no extra transform
  // allowance needed, so no react-native-ble-manager entry here.
  // A real, previously-hit bug, not preemptive caution: companion-core is
  // a sibling package (file: dependency, symlinked in), not an npm
  // workspace member — react is its peerDependency, marked optional so it
  // doesn't get its own copy auto-installed (npm 7+'s default behavior for
  // unmarked peer deps). Without this alias, `import ... from 'react'`
  // inside companion-core/src/application/useLiveView.js resolves relative
  // to companion-core's own real directory (module resolution follows
  // symlinks to their real path first), which has no ancestor node_modules
  // in common with this app at all — so it either finds a second, separate
  // React copy (if one exists) and breaks hooks with "Invalid hook call",
  // or finds none and fails outright. Forcing every 'react' import to this
  // app's single installed copy, regardless of which real directory did
  // the requiring, is the standard fix for exactly this class of problem.
  moduleNameMapper: {
    '^react$': require.resolve('react'),
  },
};
