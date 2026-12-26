import React, { useEffect } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { Stack } from 'expo-router'
import AppGuideChatBot from '../components/AppGuideChatBot'
import { useGridStore } from '../store/useGridStore'

export default function RootLayout() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        useGridStore.getState().reconnectStation()
      }
    })

    return () => subscription.remove()
  }, [])

  return (
    <View style={styles.container}>
      <Stack
        screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade_from_bottom' }} />
      </Stack>
      <AppGuideChatBot />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
})
