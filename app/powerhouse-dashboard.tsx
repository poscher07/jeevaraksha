import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { useStore } from '../store/useGridStore'

export default function PowerHouseDashboard() {
  const router = useRouter()
  const { name, localCode } = useGridStore()

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Power House Holder Dashboard</Text>
      <Text style={styles.userInfo}>
        Welcome, {name}
      </Text>
      <Text style={styles.userInfo}>
        Local Code: {localCode}
      </Text>
      <Text style={styles.cameraPrompt}>
        Live Camera Capture - Ready for substation monitoring
      </Text>
      <Text style={styles.logout}>
        Press logout to return to login
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    fontSize: 28,
    color: '#F59E0B',
    marginBottom: 20,
  },
  userInfo: {
    fontSize: 16,
    color: '#FFFFFF',
    marginBottom: 15,
  },
  cameraPrompt: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 20,
  },
  logout: {
    color: '#64748B',
    fontSize: 14,
  },
})