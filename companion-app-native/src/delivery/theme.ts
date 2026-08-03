import { useColorScheme } from 'react-native'

/**
 * Color tokens ported verbatim from an earlier web app's index.css custom
 * properties (since removed; both themes) — same palette, same "Pulse"
 * identity, just expressed as a JS object instead of CSS custom
 * properties, since RN has no CSS. Kept as a single source of truth here
 * rather than duplicating hex values across every component.
 *
 * Known, disclosed gap: the web app's display/body typefaces (Bricolage
 * Grotesque, IBM Plex Sans/Mono, loaded via a Google Fonts <link>) aren't
 * ported — custom font loading in RN needs native asset linking
 * (react-native.config.js + a native build step for each platform), which
 * can't be verified without the Xcode/Android toolchain this environment
 * doesn't have. Falls back to the system font (SF on iOS, Roboto on
 * Android) until that's set up for real and tested on-device.
 */
export const darkColors = {
  pageBg: '#05070a',
  surface: '#15181c',
  border: '#242830',
  text: '#8a929c',
  textH: '#f2f4f6',
  textDim: '#5b6570',
  accentHr: '#e0793e',
  accentHrSoft: 'rgba(224, 121, 62, 0.18)',
  accentSteps: '#48c4f0',
  accentBatteryOk: '#34d399',
  accentBatteryLow: '#f5a623',
  accentLive: '#34d399',
  accentLiveGlow: 'rgba(52, 211, 153, 0.5)',
  onboardingIce: '#48c4f0',
  onboardingIceDeep: '#1e8fc4',
  onboardingIceGlow: 'rgba(72, 196, 240, 0.45)',
  onboardingCopper: '#e0793e',
  onboardingCopperDeep: '#b85a28',
  onboardingInk: '#05070a',
}

export const lightColors = {
  pageBg: '#eef0f3',
  surface: '#ffffff',
  border: '#e3e6ea',
  text: '#5b6570',
  textH: '#10151a',
  textDim: '#9aa3ac',
  accentHr: '#c25a1e',
  accentHrSoft: 'rgba(194, 90, 30, 0.14)',
  accentSteps: '#1e8fc4',
  accentBatteryOk: '#16a34a',
  accentBatteryLow: '#d97706',
  accentLive: '#16a34a',
  accentLiveGlow: 'rgba(22, 163, 74, 0.45)',
  onboardingIce: '#48c4f0',
  onboardingIceDeep: '#1e8fc4',
  onboardingIceGlow: 'rgba(72, 196, 240, 0.45)',
  onboardingCopper: '#e0793e',
  onboardingCopperDeep: '#b85a28',
  onboardingInk: '#05070a',
}

export type Theme = typeof darkColors

export function useTheme(): Theme {
  const scheme = useColorScheme()
  // Defaults to dark for anything other than an explicit 'light' —
  // including null/undefined, which useColorScheme() can return on some
  // OS versions for "unspecified." Matches this app's actual identity
  // ("Pulse," dark-first — docs/00_Journey_Log.md 2026-07-24): both
  // themes are real and maintained, but dark is the fallback, not light.
  return scheme === 'light' ? lightColors : darkColors
}
