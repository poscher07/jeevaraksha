import React, { useEffect, useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import CameraTagSendCard from '../components/CameraTagSendCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { useGridStore } from '../store/useGridStore'

export default function PowerHouseDashboard() {
  const router = useRouter()
  const {
    name,
    localCode,
    records,
    isConnected,
    isConnecting,
    connectionError,
    confirmDisconnect,
    reenergizeLine,
    startBackgroundSync,
  } = useGridStore()
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)
  const cleanLocalCode = String(localCode).trim()
  const activeRecords = records.filter(
    (record) =>
      String(record.localCode).trim() === cleanLocalCode &&
      record.status !== 'REENERGIZED'
  )

  useEffect(() => startBackgroundSync(), [localCode, startBackgroundSync])
  const rejectedRecord = activeRecords.find(
    (record) => record.status === 'DISCONNECT_REJECTED'
  )
  const activeCameraRequestId = cameraRequestId || rejectedRecord?.id || null

  const handleDisconnectSend = (
    requestId: string,
    data: ConfirmationCardData
  ) => {
    confirmDisconnect(
      requestId,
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
        ? 'Sent to Lineman — waiting for photo approval.'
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
    <SafeAreaView style={styles.container} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <AnimatedEntrance>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerIdentity}>
            <Text style={styles.title}>Jeeva Raksha</Text>
            <Text style={styles.subheader}>Power House Holder - {name}</Text>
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

      <AnimatedEntrance delay={100}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Station requests</Text>
        {activeRecords.length === 0 ? (
          <Text style={styles.emptyText}>
            New Station Request · Waiting for incoming lineman requests.
          </Text>
        ) : (
          activeRecords.map((record, index) => (
            <AnimatedEntrance key={record.id} delay={Math.min(index * 60, 300)}>
            <View style={styles.requestCard}>
              <Text style={styles.recordTitle}>
                {record.feederLine} · {record.status.replaceAll('_', ' ')}
              </Text>
              <Text style={styles.value}>Lineman: {record.linemanName}</Text>
              <Text style={styles.value}>Fault: {record.issueMessage}</Text>
              <Text style={styles.meta}>
                Requested {new Date(record.requestedAt).toLocaleString()}
              </Text>
              {record.disconnectProof && (
                <View style={styles.proofSection}>
                  <Text style={styles.proofTitle}>Disconnect proof photo</Text>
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
                  <Text style={styles.value}>
                    {record.disconnectProof.taggedMessage}
                  </Text>
                  <Text style={styles.meta}>
                    {new Date(record.disconnectProof.timestamp).toLocaleString()}
                  </Text>
                </View>
              )}
              {record.status === 'DISCONNECTED_PENDING_APPROVAL' && (
                <View style={styles.pendingApprovalCard}>
                  <Text style={styles.pendingApprovalText}>
                    Sent to Lineman — Waiting for Lineman Photo Approval...
                  </Text>
                </View>
              )}
              {record.status === 'DISCONNECT_REJECTED' && (
                <View style={styles.rejectionBanner}>
                  <Text style={styles.rejectionTitle}>
                    ⚠️ PHOTO REJECTED BY LINEMAN ({record.linemanName})
                  </Text>
                  <Text style={styles.rejectionReason}>
                    Reason: {record.rejectionReason || 'No reason provided'}
                  </Text>
                  {record.rejectedAt && (
                    <Text style={styles.rejectionReason}>
                      Rejected {new Date(record.rejectedAt).toLocaleString()}
                    </Text>
                  )}
                </View>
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
                <AnimatedPressable
                  style={styles.confirmButton}
                  onPress={() => setCameraRequestId(record.id)}
                >
                  <Text style={styles.confirmButtonText}>
                    Capture breaker OFF proof
                  </Text>
                </AnimatedPressable>
              )}
              {record.status === 'WORK_COMPLETED' && (
                <AnimatedPressable
                  style={styles.reenergizeButton}
                  onPress={() => handleReenergize(record.id)}
                >
                  <Text style={styles.reenergizeButtonText}>
                    Mark line re-energized
                  </Text>
                </AnimatedPressable>
              )}
            </View>
            </AnimatedEntrance>
          ))
        )}
      </View>
      </AnimatedEntrance>

      {activeCameraRequestId && (
        <AnimatedEntrance>
        <CameraTagSendCard
          onSend={(data) => handleDisconnectSend(activeCameraRequestId, data)}
          sendLabel={
            records.find((record) => record.id === activeCameraRequestId)?.status ===
            'DISCONNECT_REJECTED'
              ? '↻ RESEND VERIFIED DISCONNECT PHOTO'
              : undefined
          }
        />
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
    borderWidth: 1,
    borderColor: '#FCD34D',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 10,
    elevation: 5,
  },
  confirmButtonText: { color: '#111827', fontSize: 14, fontWeight: '600' },
  pendingApprovalCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#713F12',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  pendingApprovalText: { color: '#FEF3C7', fontSize: 14, fontWeight: '700' },
  rejectionBanner: {
    marginTop: 12,
    padding: 14,
    backgroundColor: '#7F1D1D',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#FCA5A5',
  },
  rejectionTitle: { color: '#FEE2E2', fontSize: 15, fontWeight: '800' },
  rejectionReason: { color: '#FFFFFF', fontSize: 14, marginTop: 8 },
  reenergizeButton: {
    backgroundColor: '#10B981',
    padding: 12,
    borderRadius: 7,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#6EE7B7',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.42,
    shadowRadius: 10,
    elevation: 5,
  },
  reenergizeButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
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
