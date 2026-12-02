import React, { useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useGridStore } from '../store/useGridStore'
import CameraTagSendCard from '../components/CameraTagSendCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'

interface IncomingRequest {
  id: string
  linemanName: string
  lineNumber: string
  faultMessage: string
  timestamp: string
  photoUri?: string
}

export default function PowerHouseDashboard() {
  const router = useRouter()
  const { name, localCode } = useGridStore()
  const [incomingRequests] = useState<IncomingRequest[]>([
    {
      id: '1',
      linemanName: 'Ramesh Kumar',
      lineNumber: 'F12',
      faultMessage: 'Tree fallen on F12',
      timestamp: '2026-12-02T23:37:57.916Z',
    },
    {
      id: '2',
      linemanName: 'Suresh Patel',
      lineNumber: 'F15',
      faultMessage: 'Transformer overheating',
      timestamp: '2026-12-02T22:37:57.916Z',
    },
  ])
  const [cameraVisible, setCameraVisible] = useState(false)
  const [sendCardData, setSendCardData] = useState<ConfirmationCardData | null>(null)

  const handleSendCard = (data: ConfirmationCardData) => {
    setSendCardData(data)
    Alert.alert('Sent', 'Confirmation sent to Lineman')
    setCameraVisible(false)
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Jeeva Raksha</Text>
        <Text style={styles.subheader}>Power House Holder - {name}</Text>
        <Text style={styles.code}>Local Code: {localCode}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Incoming Alerts Feed</Text>
        {incomingRequests.length === 0 ? (
          <Text style={styles.emptyText}>No active requests</Text>
        ) : (
          incomingRequests.map((item) => (
            <View key={item.id} style={styles.requestCard}>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Lineman:</Text>
                <Text style={styles.value}>{item.linemanName}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Line:</Text>
                <Text style={styles.value}>{item.lineNumber}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Fault:</Text>
                <Text style={styles.value}>{item.faultMessage}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>When:</Text>
                <Text style={styles.value}>
                  {new Date(item.timestamp).toLocaleTimeString()}
                </Text>
              </View>
              {item.photoUri && (
                <Image source={{ uri: item.photoUri }} style={styles.thumb} />
              )}
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={() => setCameraVisible(true)}
              >
                <Text style={styles.confirmBtnText}>Confirm breaker is OFF</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {cameraVisible && <CameraTagSendCard onSend={handleSendCard} />}

      {sendCardData && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Power House Confirmation</Text>
          <Text style={styles.confirmInfo}>
            Confirmation tagged: {sendCardData.message} at{' '}
            {new Date(sendCardData.timestamp).toLocaleTimeString()}
          </Text>
          <Text style={styles.confirmInfo}>RE-ENERGIZE LINE &amp; CLOSE</Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.recordsButton}
        onPress={() => router.push('/records')}
      >
        <Text style={styles.recordsButtonText}>View safety records</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20 },
  header: { alignItems: 'center', marginBottom: 20 },
  title: { fontSize: 28, color: '#F59E0B', fontWeight: 'bold' },
  subheader: { fontSize: 16, color: '#FFFFFF', marginTop: 4 },
  code: { color: '#94A3B8', fontSize: 14, marginTop: 2 },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    borderRadius: 8,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 18, color: '#F59E0B', marginBottom: 12 },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 20,
  },
  requestCard: {
    backgroundColor: '#1e293b',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: { color: '#94A3B8', fontSize: 12 },
  value: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  thumb: { width: 50, height: 50, borderRadius: 6, marginTop: 4 },
  confirmBtn: {
    backgroundColor: '#F59E0B',
    padding: 10,
    borderRadius: 4,
    marginTop: 8,
    alignItems: 'center',
  },
  confirmBtnText: { color: '#111827', fontSize: 12, fontWeight: '600' },
  confirmInfo: { color: '#CCCCCC', fontSize: 14, marginBottom: 4 },
  recordsButton: { padding: 14, alignItems: 'center' },
  recordsButtonText: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
})
