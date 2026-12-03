import React, { useEffect } from 'react'
import { AppState } from 'react-native'
import { Stack } from 'expo-router'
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
    <Stack
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <Stack.Screen name="index" options={{ animation: 'fade_from_bottom' }} />
    </Stack>
  )
}
