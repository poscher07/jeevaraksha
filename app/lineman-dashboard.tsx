import React, { useEffect, useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import CameraTagSendCard from '../components/CameraTagSendCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { useGridStore } from '../store/useGridStore'

export default function LineManDashboard() {
  const router = useRouter()
  const {
    name,
    localCode,
    records,
    isConnected,
    isConnecting,
    connectionError,
    createRequest,
    approveDisconnect,
    rejectDisconnect,
    confirmCompletion,
    startBackgroundSync,
  } = useGridStore()
  const [feederLine, setFeederLine] = useState('')
  const [faultMessage, setFaultMessage] = useState('')
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null)

  useEffect(() => startBackgroundSync(), [localCode, startBackgroundSync])

  const myRecords = records.filter(
    (record) =>
      record.linemanName === name.trim() && record.status !== 'REENERGIZED'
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
    <SafeAreaView style={styles.container} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <AnimatedEntrance>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIdentity}>
            <Text style={styles.title}>Jeeva Raksha</Text>
            <Text style={styles.subheader}>Lineman - {name}</Text>
            <Text style={styles.code}>Local Code: {localCode}</Text>
          </View>
          <AnimatedPressable
            style={styles.recordsButton}
            onPress={() => router.push('/records')}
          >
            <Text style={styles.recordsButtonText}>📋 RECORDS</Text>
          </AnimatedPressable>
        </View>
        <Text style={[styles.connection, isConnected ? styles.online : styles.offline]}>
          {isConnected
            ? 'Live Station Connected (4G/5G Online)'
            : isConnecting
              ? 'Connecting to Station Server...'
              : 'Offline - local updates enabled'}
        </Text>
        {!!connectionError && <Text style={styles.connectionError}>{connectionError}</Text>}
      </View>
      </AnimatedEntrance>

      <AnimatedEntrance delay={80}>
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
        <AnimatedPressable style={styles.primaryButton} onPress={handleSendRequest}>
          <Text style={styles.primaryButtonText}>Send request</Text>
        </AnimatedPressable>
      </View>
      </AnimatedEntrance>

      {myRecords.length > 0 && (
        <AnimatedEntrance delay={150}>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Station requests</Text>
          {myRecords.map((record, index) => (
            <AnimatedEntrance key={record.id} delay={Math.min(index * 60, 300)}>
            <View style={styles.recordCard}>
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
                  {record.status === 'DISCONNECTED_PENDING_APPROVAL' && (
                    <View style={styles.approvalGate}>
                      <AnimatedPressable
                        style={styles.approveButton}
                        onPress={() => {
                          approveDisconnect(record.id)
                          setRejectingRequestId(null)
                        }}
                      >
                        <Text style={styles.gateButtonText}>✅ APPROVE PHOTO</Text>
                      </AnimatedPressable>
                      <AnimatedPressable
                        style={styles.rejectButton}
                        onPress={() =>
                          setRejectingRequestId(
                            rejectingRequestId === record.id ? null : record.id
                          )
                        }
                      >
                        <Text style={styles.gateButtonText}>❌ REJECT PHOTO</Text>
                      </AnimatedPressable>
                      {rejectingRequestId === record.id && (
                        <View style={styles.rejectionReasons}>
                          <AnimatedPressable
                            style={styles.reasonButton}
                            onPress={() => {
                              rejectDisconnect(record.id, 'Wrong line disconnected')
                              setRejectingRequestId(null)
                            }}
                          >
                            <Text style={styles.reasonButtonText}>
                              Wrong line disconnected
                            </Text>
                          </AnimatedPressable>
                          <AnimatedPressable
                            style={styles.reasonButton}
                            onPress={() => {
                              rejectDisconnect(
                                record.id,
                                'Image quality not satisfied'
                              )
                              setRejectingRequestId(null)
                            }}
                          >
                            <Text style={styles.reasonButtonText}>
                              Image quality not satisfied
                            </Text>
                          </AnimatedPressable>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}
              {record.status === 'DISCONNECT_REJECTED' && (
                <View style={styles.waitingCard}>
                  <Text style={styles.waitingText}>
                    Waiting for Power House to resend verified disconnect photo...
                  </Text>
                  {record.rejectionReason && (
                    <Text style={styles.recordMeta}>
                      Rejected: {record.rejectionReason}
                    </Text>
                  )}
                </View>
              )}
              {record.status === 'DISCONNECTED_APPROVED' && (
                <AnimatedPressable
                  style={styles.primaryButton}
                  onPress={() => setCameraRequestId(record.id)}
                >
                  <Text style={styles.primaryButtonText}>Capture completion proof</Text>
                </AnimatedPressable>
              )}
              {record.completionProof && (
                <Text style={styles.recordMeta}>
                  Completion: {record.completionProof.taggedMessage}
                </Text>
              )}
            </View>
            </AnimatedEntrance>
          ))}
        </View>
        </AnimatedEntrance>
      )}

      {cameraRequestId &&
        records.some(
          (record) =>
            record.id === cameraRequestId &&
            record.status === 'DISCONNECTED_APPROVED'
        ) && (
        <AnimatedEntrance>
        <CameraTagSendCard onSend={handleCompletionSend} />
        </AnimatedEntrance>
      )}

    </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20 },
  header: { marginBottom: 20 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  headerIdentity: { flex: 1, flexShrink: 1 },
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
    borderWidth: 1,
    borderColor: '#FCD34D',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 10,
    elevation: 5,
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
  approvalGate: { marginTop: 14, gap: 8 },
  approveButton: {
    backgroundColor: '#059669',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  rejectButton: {
    backgroundColor: '#B91C1C',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  gateButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  rejectionReasons: { gap: 8, marginTop: 2 },
  reasonButton: {
    backgroundColor: '#7F1D1D',
    padding: 12,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  reasonButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  waitingCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#7F1D1D',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  waitingText: { color: '#FEE2E2', fontSize: 14, fontWeight: '700' },
  proofTitle: { color: '#F59E0B', fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 220,
    borderRadius: 8,
    marginTop: 8,
  },
  recordsButton: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: '#1e293b',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#F59E0B',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
    elevation: 7,
  },
  recordsButtonText: { color: '#FCD34D', fontSize: 13, fontWeight: '700' },
})
