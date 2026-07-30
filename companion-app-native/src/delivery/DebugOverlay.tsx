import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { subscribeDebugLog } from '../debugLog'

/**
 * Temporary, visible debug overlay — see debugLog.js's header comment for
 * why: neither Metro's remote console nor the device's native syslog
 * surfaced JS console output while debugging a live BLE connection on a
 * real iPhone, so rendering the actual log text directly in the app is
 * the one channel guaranteed to work regardless of what's wrong with the
 * logging pipeline. Safe to delete once BLE connectivity is confirmed
 * working end to end.
 */
export function DebugOverlay() {
  const [lines, setLines] = useState<string[]>([])

  useEffect(() => subscribeDebugLog(setLines), [])

  if (lines.length === 0) return null

  return (
    <View style={styles.container} pointerEvents="none">
      <ScrollView>
        {lines.map((line, i) => (
          <Text key={i} style={styles.line}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    maxHeight: 160,
    backgroundColor: 'rgba(0,0,0,0.85)',
    borderRadius: 8,
    padding: 8,
  },
  line: { color: '#0f0', fontSize: 10, fontFamily: 'Menlo' },
})
