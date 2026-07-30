/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

test('renders correctly', async () => {
  // App.tsx now starts a real setTimeout (the splash-screen duration) on
  // mount -- fake timers + an explicit unmount keep it from firing after
  // this test's Jest environment has already torn down, which otherwise
  // surfaces as a noisy (harmless, but real) "trying to import a file
  // after the environment has been torn down" warning.
  jest.useFakeTimers();
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  ReactTestRenderer.act(() => {
    jest.runAllTimers();
  });
  ReactTestRenderer.act(() => {
    renderer!.unmount();
  });
  jest.useRealTimers();
});
