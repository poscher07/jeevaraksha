import React, { useEffect, useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import CameraTagSendCard from '../components/CameraTagSendCard'
import PowerHouseAlerts from '../components/PowerHouseAlerts'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { colors, raisedShadow } from '../components/SoftTheme'
import { selectActiveLocks, useGridStore } from '../store/useGridStore'

export default function PowerHouseDashboard() {
  const router = useRouter()
  const { width: windowWidth } = useWindowDimensions()
  const compactHeader = windowWidth < 520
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
    logout,
  } = useGridStore()
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)
  const cleanLocalCode = String(localCode).trim()
  const activeRecords = records.filter(
    (record) =>
      String(record.localCode).trim() === cleanLocalCode &&
      record.status !== 'REENERGIZED'
  )
  const stationRecords = records.filter(
    (record) => String(record.localCode).trim() === cleanLocalCode
  )
  const feederIds = [
    ...new Set(
      stationRecords.map((record) => record.feederId?.trim() || 'Feeder 1')
    ),
  ]
  const feederActiveLockCounts = new Map(
    feederIds.map((feederId) => [
      feederId,
      selectActiveLocks(records, cleanLocalCode, feederId).length,
    ])
  )
  const hasActiveFeederLocks = (feederId: string) =>
    (feederActiveLockCounts.get(feederId) || 0) > 0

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

  const handleLogout = async () => {
    try {
      await logout()
      router.replace('/')
    } catch (error) {
      Alert.alert(
        'Unable to log out',
        error instanceof Error ? error.message : 'The saved session could not be cleared.'
      )
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
    <ScrollView contentContainerStyle={styles.content}>
      <AnimatedEntrance>
      <View style={styles.header}>
        <View style={[styles.headerRow, compactHeader && styles.compactHeaderRow]}>
          <View
            style={[
              styles.headerIdentity,
              compactHeader && styles.compactHeaderIdentity,
            ]}
          >
            <Text style={styles.title}>Jeeva Raksha</Text>
            <Text style={styles.subheader}>Power House Holder - {name}</Text>
            <Text style={styles.code}>Local Code: {localCode}</Text>
          </View>
          <View
            style={[
              styles.headerActions,
              compactHeader && styles.compactHeaderActions,
            ]}
          >
            <PowerHouseAlerts />
            <AnimatedPressable
              style={styles.recordsButton}
              onPress={() => router.push('/records')}
              hoverColor={colors.amber}
            >
              <Text style={styles.recordsButtonText}>📋 RECORDS</Text>
            </AnimatedPressable>
            <AnimatedPressable
              style={styles.logoutButton}
              onPress={() => void handleLogout()}
              hoverColor={colors.crimson}
            >
              <Text style={styles.logoutButtonText}>Logout</Text>
            </AnimatedPressable>
          </View>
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

      {feederIds.length > 0 && (
        <AnimatedEntrance delay={60}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Feeder lock status</Text>
            {feederIds.map((feederId) => {
              const locks = selectActiveLocks(records, cleanLocalCode, feederId)
              const workingNames = [
                ...new Set(
                  locks.map((record) => record.linemanName?.trim() || 'Line Man')
                ),
              ]
              const isLocked = locks.length > 0

              return (
                <View
                  key={feederId}
                  style={[
                    styles.feederLockBadge,
                    isLocked
                      ? styles.feederLockedBadge
                      : styles.feederClearedBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.feederLockText,
                      isLocked
                        ? styles.feederLockedText
                        : styles.feederClearedText,
                    ]}
                  >
                    {isLocked
                      ? `🔒 ${feederId}: LOCKED — ${locks.length} Active Lock${locks.length === 1 ? '' : 's'} Remaining (Working: ${workingNames.join(', ')})`
                      : `🔓 ${feederId}: ALL LOCKS CLEARED — SAFE TO RE-ENERGIZE`}
                  </Text>
                </View>
              )
            })}
          </View>
        </AnimatedEntrance>
      )}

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
              <Text style={styles.value}>
                Lineman: {record.linemanName || 'Line Man'}
              </Text>
              <Text style={styles.value}>
                Feeder ID: {record.feederId || 'Feeder 1'} · LOTO:{' '}
                {(record.lockStatus || 'PENDING_LOCK').replace('_', ' ')}
              </Text>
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
                    ⚠️ PHOTO REJECTED BY LINEMAN ({record.linemanName || 'Line Man'})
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
                  <Text style={styles.value}>
                    Lineman: {record.linemanName || 'Line Man'}
                  </Text>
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
                  hoverColor={colors.amber}
                >
                  <Text style={styles.confirmButtonText}>
                    Capture breaker OFF proof
                  </Text>
                </AnimatedPressable>
              )}
              {record.status === 'WORK_COMPLETED' && (
                <AnimatedPressable
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: hasActiveFeederLocks(record.feederId || 'Feeder 1'),
                  }}
                  disabled={hasActiveFeederLocks(record.feederId || 'Feeder 1')}
                  style={[
                    styles.reenergizeButton,
                    hasActiveFeederLocks(record.feederId || 'Feeder 1') &&
                      styles.disabledButton,
                  ]}
                  onPress={() => handleReenergize(record.id)}
                  hoverColor={colors.emerald}
                >
                  <Text style={styles.reenergizeButtonText}>
                    Confirm Re-Energized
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
  container: { flex: 1, backgroundColor: colors.surface },
  content: {
    padding: 20,
    paddingBottom: 112,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    overflow: 'visible',
  },
  header: { marginBottom: 20 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  compactHeaderRow: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
  headerIdentity: { flex: 1, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  compactHeaderIdentity: { flex: 0, width: '100%' },
  compactHeaderActions: { alignSelf: 'flex-end' },
  title: { fontSize: 28, color: colors.heading, fontWeight: 'bold' },
  subheader: { fontSize: 16, color: colors.text, marginTop: 4 },
  code: { color: colors.muted, fontSize: 14, marginTop: 2 },
  connection: { fontSize: 13, marginTop: 10, textAlign: 'center' },
  online: { color: '#059669' },
  offline: { color: colors.amber },
  connectionError: {
    color: '#B91C1C',
    fontSize: 12,
    marginTop: 6,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    padding: 18,
    borderRadius: 16,
    marginBottom: 16,
    ...raisedShadow,
  },
  sectionTitle: { fontSize: 18, color: colors.heading, marginBottom: 14 },
  emptyText: { color: colors.muted, textAlign: 'center', paddingVertical: 12 },
  feederLockBadge: {
    padding: 11,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  feederLockedBadge: { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
  feederClearedBadge: { backgroundColor: '#D1FAE5', borderColor: '#6EE7B7' },
  feederLockText: { fontSize: 13, fontWeight: '700' },
  feederLockedText: { color: '#92400E' },
  feederClearedText: { color: '#047857' },
  requestCard: {
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    ...raisedShadow,
  },
  recordTitle: { color: colors.amber, fontSize: 16, fontWeight: '600' },
  value: { color: colors.text, fontSize: 14, marginTop: 6 },
  meta: { color: colors.muted, fontSize: 12, marginTop: 8 },
  proofSection: { marginTop: 12 },
  proofTitle: { color: colors.heading, fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 180,
    borderRadius: 16,
    marginTop: 8,
    ...raisedShadow,
  },
  confirmButton: {
    backgroundColor: colors.gold,
    padding: 12,
    borderRadius: 16,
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
  confirmButtonText: { color: colors.heading, fontSize: 14, fontWeight: '600' },
  pendingApprovalCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  pendingApprovalText: { color: '#92400E', fontSize: 14, fontWeight: '700' },
  rejectionBanner: {
    marginTop: 12,
    padding: 14,
    backgroundColor: '#FEE2E2',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.crimson,
  },
  rejectionTitle: { color: '#B91C1C', fontSize: 15, fontWeight: '800' },
  rejectionReason: { color: colors.text, fontSize: 14, marginTop: 8 },
  reenergizeButton: {
    backgroundColor: colors.emerald,
    padding: 12,
    borderRadius: 16,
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
  disabledButton: { opacity: 0.45 },
  recordsButton: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.amber,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 12,
    elevation: 7,
  },
  recordsButtonText: { color: colors.amber, fontSize: 13, fontWeight: '700' },
  logoutButton: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.crimson,
    ...raisedShadow,
  },
  logoutButtonText: { color: colors.crimson, fontSize: 13, fontWeight: '700' },
})
