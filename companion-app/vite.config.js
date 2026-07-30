import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // companion-core (its useLiveView.js calls real React hooks) is a
  // symlinked sibling package, not an npm workspace member — Vite's
  // default resolution would otherwise let it resolve 'react' via its own
  // real directory, landing on a second React copy if one's present there
  // and breaking hooks with "Invalid hook call" (verified for real in
  // companion-app-native's Jest suite, 2026-07-30 — same root cause here,
  // just not yet hit in this app's own tests since none of them render
  // useLiveView through a real hook tree). dedupe is Vite's documented
  // fix for exactly this "linked package, shared peer dependency" case.
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
})
