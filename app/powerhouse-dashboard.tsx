import React, { useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import CameraTagSendCard from '../components/CameraTagSendCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { useGridStore } from '../store/useGridStore'

export default function PowerHouseDashboard() {
  const router = useRouter()
  const {
    name,
    localCode,
    records,
    isConnected,
    connectionError,
    confirmDisconnect,
    reenergizeLine,
  } = useGridStore()
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)

  const handleDisconnectSend = (data: ConfirmationCardData) => {
    if (!cameraRequestId) return

    confirmDisconnect(
      cameraRequestId,
      {
        photoBase64: data.photoBase64,
        photoUri: data.photoUri,
        taggedMessage: data.message,
        timestamp: data.timestamp,
      },
      name
    )
    setCameraRequestId(null)
    Alert.alert(
      'Disconnect proof saved',
      isConnected
        ? 'The lineman has been notified.'
        : 'Proof is saved locally and will sync after reconnecting.'
    )
  }

  const handleReenergize = (requestId: string) => {
    reenergizeLine(requestId)
    Alert.alert(
      'Status updated',
      isConnected
        ? 'The station record is marked re-energized.'
        : 'The update is saved locally and will sync after reconnecting.'
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Jeeva Raksha</Text>
        <Text style={styles.subheader}>Power House Holder - {name}</Text>
        <Text style={styles.code}>Local Code: {localCode}</Text>
        <Text style={[styles.connection, isConnected ? styles.online : styles.offline]}>
          {isConnected ? 'Connected to station' : 'Offline - local updates enabled'}
        </Text>
        {!!connectionError && <Text style={styles.connectionError}>{connectionError}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Station requests</Text>
        {records.length === 0 ? (
          <Text style={styles.emptyText}>No requests have been received.</Text>
        ) : (
          records.map((record) => (
            <View key={record.id} style={styles.requestCard}>
              <Text style={styles.recordTitle}>
                {record.feederLine} · {record.status.replaceAll('_', ' ')}
              </Text>
              <Text style={styles.value}>Lineman: {record.linemanName}</Text>
              <Text style={styles.value}>Fault: {record.issueMessage}</Text>
              <Text style={styles.meta}>
                Requested {new Date(record.requestedAt).toLocaleString()}
              </Text>
              {record.disconnectProof && (
                <Text style={styles.meta}>
                  Disconnect proof: {record.disconnectProof.taggedMessage}
                </Text>
              )}
              {record.completionProof && (
                <View style={styles.proofSection}>
                  <Text style={styles.proofTitle}>
                    Lineman Completion Camera Photo
                  </Text>
                  <Text style={styles.value}>Lineman: {record.linemanName}</Text>
                  {(record.completionProof.photoBase64 ||
                    record.completionProof.photoUri) && (
                    <Image
                      source={{
                        uri:
                          record.completionProof.photoBase64 ||
                          record.completionProof.photoUri,
                      }}
                      style={styles.proofPhoto}
                      resizeMode="cover"
                    />
                  )}
                  <Text style={styles.value}>
                    {record.completionProof.taggedMessage}
                  </Text>
                  <Text style={styles.meta}>
                    {new Date(record.completionProof.timestamp).toLocaleString()}
                  </Text>
                </View>
              )}
              {record.status === 'REQUESTED' && (
                <TouchableOpacity
                  style={styles.confirmButton}
                  onPress={() => setCameraRequestId(record.id)}
                >
                  <Text style={styles.confirmButtonText}>
                    Capture breaker OFF proof
                  </Text>
                </TouchableOpacity>
              )}
              {record.status === 'WORK_COMPLETED' && (
                <TouchableOpacity
                  style={styles.reenergizeButton}
                  onPress={() => handleReenergize(record.id)}
                >
                  <Text style={styles.reenergizeButtonText}>
                    Mark line re-energized
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>

      {cameraRequestId && (
        <CameraTagSendCard onSend={handleDisconnectSend} />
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
  connection: { fontSize: 13, marginTop: 10, textAlign: 'center' },
  online: { color: '#34D399' },
  offline: { color: '#FBBF24' },
  connectionError: {
    color: '#FCA5A5',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 18,
    borderRadius: 8,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 18, color: '#F59E0B', marginBottom: 14 },
  emptyText: { color: '#94A3B8', textAlign: 'center', paddingVertical: 12 },
  requestCard: {
    backgroundColor: '#1e293b',
    padding: 14,
    borderRadius: 8,
    marginBottom: 12,
  },
  recordTitle: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
  value: { color: '#FFFFFF', fontSize: 14, marginTop: 6 },
  meta: { color: '#94A3B8', fontSize: 12, marginTop: 8 },
  proofSection: { marginTop: 12 },
  proofTitle: { color: '#F59E0B', fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    marginTop: 8,
  },
  confirmButton: {
    backgroundColor: '#F59E0B',
    padding: 12,
    borderRadius: 7,
    alignItems: 'center',
    marginTop: 10,
  },
  confirmButtonText: { color: '#111827', fontSize: 14, fontWeight: '600' },
  reenergizeButton: {
    backgroundColor: '#10B981',
    padding: 12,
    borderRadius: 7,
    alignItems: 'center',
    marginTop: 10,
  },
  reenergizeButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  recordsButton: { padding: 14, alignItems: 'center' },
  recordsButtonText: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
})
