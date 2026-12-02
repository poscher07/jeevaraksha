import React, { useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import CameraTagSendCard from '../components/CameraTagSendCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { useGridStore } from '../store/useGridStore'

export default function LineManDashboard() {
  const router = useRouter()
  const {
    name,
    localCode,
    records,
    isConnected,
    connectionError,
    createRequest,
    confirmCompletion,
  } = useGridStore()
  const [feederLine, setFeederLine] = useState('')
  const [faultMessage, setFaultMessage] = useState('')
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)

  const myRecords = records.filter(
    (record) => record.linemanName === name.trim()
  )

  const handleSendRequest = () => {
    if (!feederLine.trim() || !faultMessage.trim()) {
      Alert.alert('Fields required', 'Please enter feeder line and fault message.')
      return
    }

    const requestId = createRequest({ linemanName: name, feederLine, issueMessage: faultMessage })
    if (!requestId) {
      Alert.alert('Request not saved', 'Check the station code and request details.')
      return
    }

    setFeederLine('')
    setFaultMessage('')
    Alert.alert(
      'Request saved',
      isConnected
        ? 'The Power House has been notified.'
        : 'Saved locally. It will sync when the station server reconnects.'
    )
  }

  const handleCompletionSend = (data: ConfirmationCardData) => {
    if (!cameraRequestId) return

    confirmCompletion(cameraRequestId, {
      photoBase64: data.photoBase64,
      photoUri: data.photoUri,
      taggedMessage: data.message,
      timestamp: data.timestamp,
    })
    setCameraRequestId(null)
    Alert.alert(
      'Completion saved',
      isConnected
        ? 'Completion proof was sent to the Power House.'
        : 'Completion proof is saved locally and will sync after reconnecting.'
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Jeeva Raksha</Text>
        <Text style={styles.subheader}>Lineman - {name}</Text>
        <Text style={styles.code}>Local Code: {localCode}</Text>
        <Text style={[styles.connection, isConnected ? styles.online : styles.offline]}>
          {isConnected ? 'Connected to station' : 'Offline - local updates enabled'}
        </Text>
        {!!connectionError && <Text style={styles.connectionError}>{connectionError}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Report a fault</Text>
        <Text style={styles.label}>Feeder line</Text>
        <TextInput
          placeholder="e.g., F10"
          placeholderTextColor="#94A3B8"
          value={feederLine}
          onChangeText={setFeederLine}
          style={styles.input}
          returnKeyType="next"
        />
        <Text style={styles.label}>Fault description</Text>
        <TextInput
          placeholder="Describe the issue"
          placeholderTextColor="#94A3B8"
          value={faultMessage}
          onChangeText={setFaultMessage}
          style={[styles.input, styles.multilineInput]}
          autoCapitalize="sentences"
          multiline
        />
        <TouchableOpacity style={styles.primaryButton} onPress={handleSendRequest}>
          <Text style={styles.primaryButtonText}>Send request</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Station requests</Text>
        {myRecords.length === 0 ? (
          <Text style={styles.emptyText}>No requests for this station yet.</Text>
        ) : (
          myRecords.map((record) => (
            <View key={record.id} style={styles.recordCard}>
              <Text style={styles.recordTitle}>
                {record.feederLine} · {record.status.replaceAll('_', ' ')}
              </Text>
              <Text style={styles.recordText}>{record.issueMessage}</Text>
              <Text style={styles.recordMeta}>
                Requested {new Date(record.requestedAt).toLocaleString()}
              </Text>
              {record.disconnectProof && (
                <View style={styles.proofSection}>
                  <Text style={styles.proofTitle}>
                    Power House Disconnect Camera Photo
                  </Text>
                  {(record.disconnectProof.photoBase64 ||
                    record.disconnectProof.photoUri) && (
                    <Image
                      source={{
                        uri:
                          record.disconnectProof.photoBase64 ||
                          record.disconnectProof.photoUri,
                      }}
                      style={styles.proofPhoto}
                      resizeMode="cover"
                    />
                  )}
                  <Text style={styles.recordText}>
                    {record.disconnectProof.taggedMessage}
                  </Text>
                  <Text style={styles.recordMeta}>
                    Power House Operator: {record.disconnectProof.powerHouseOperator}
                  </Text>
                  <Text style={styles.recordMeta}>
                    {new Date(record.disconnectProof.timestamp).toLocaleString()}
                  </Text>
                </View>
              )}
              {record.status === 'DISCONNECTED_VERIFIED' && (
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={() => setCameraRequestId(record.id)}
                >
                  <Text style={styles.primaryButtonText}>Capture completion proof</Text>
                </TouchableOpacity>
              )}
              {record.completionProof && (
                <Text style={styles.recordMeta}>
                  Completion: {record.completionProof.taggedMessage}
                </Text>
              )}
            </View>
          ))
        )}
      </View>

      {cameraRequestId && (
        <CameraTagSendCard onSend={handleCompletionSend} />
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
  label: { color: '#FFFFFF', fontSize: 14, marginBottom: 6 },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    padding: 12,
    borderRadius: 6,
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 14,
  },
  multilineInput: { minHeight: 84, textAlignVertical: 'top' },
  primaryButton: {
    backgroundColor: '#F59E0B',
    padding: 13,
    borderRadius: 7,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: { color: '#111827', fontSize: 15, fontWeight: '600' },
  emptyText: { color: '#94A3B8', textAlign: 'center', paddingVertical: 12 },
  recordCard: {
    backgroundColor: '#1e293b',
    padding: 14,
    borderRadius: 8,
    marginBottom: 12,
  },
  recordTitle: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
  recordText: { color: '#FFFFFF', fontSize: 14, marginTop: 6 },
  recordMeta: { color: '#94A3B8', fontSize: 12, marginTop: 8 },
  proofSection: { marginTop: 12 },
  proofTitle: { color: '#F59E0B', fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 180,
    borderRadius: 8,
    marginTop: 8,
  },
  recordsButton: { padding: 14, alignItems: 'center' },
  recordsButtonText: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
})
