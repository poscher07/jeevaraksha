import React from 'react'
import { Stack } from 'expo-router'

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
    >
      <Stack.Screen name="index" options={{ animation: 'fade_from_bottom' }} />
    </Stack>
  )
}
