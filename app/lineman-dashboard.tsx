import React, { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import CameraTagSendCard from '../components/CameraTagSendCard'
import LinemanSOSCard from '../components/LinemanSOSCard'
import type { ConfirmationCardData } from '../components/CameraTagSendCard'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { colors, insetSurface, raisedShadow } from '../components/SoftTheme'
import { checkLocationPermissionOnce } from '../utils/location'
import {
  getLockedByNames,
  selectActiveLocks,
  useGridStore,
} from '../store/useGridStore'

export default function LineManDashboard() {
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
    createRequest,
    approveDisconnect,
    rejectDisconnect,
    confirmCompletion,
    startBackgroundSync,
    logout,
  } = useGridStore()
  const [linemanName, setLinemanName] = useState(name)
  const [loadedNamePreferenceFor, setLoadedNamePreferenceFor] = useState('')
  const [selectedFeeder, setSelectedFeeder] = useState('Feeder 1')
  const [customFeederId, setCustomFeederId] = useState('')
  const [feederLine, setFeederLine] = useState('')
  const [faultMessage, setFaultMessage] = useState('')
  const [cameraRequestId, setCameraRequestId] = useState<string | null>(null)
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null)
  const [processingActionId, setProcessingActionId] = useState<string | null>(null)
  const processingActionRef = useRef<string | null>(null)
  const processingActionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => startBackgroundSync(), [localCode, startBackgroundSync])
  useEffect(
    () => () => {
      if (processingActionTimeout.current) {
        clearTimeout(processingActionTimeout.current)
      }
    },
    []
  )
  useEffect(() => {
    void checkLocationPermissionOnce()
  }, [])

  useEffect(() => {
    let cancelled = false
    const preferenceKey = `@jeevaraksha_lineman_name_${localCode}`
    if (!localCode) return () => undefined

    AsyncStorage.getItem(preferenceKey)
      .then((savedName) => {
        if (cancelled) return
        setLinemanName(savedName?.trim() || name || 'Line Man')
        setLoadedNamePreferenceFor(localCode)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadedNamePreferenceFor(localCode)
        Alert.alert(
          'Name preference unavailable',
          error instanceof Error
            ? error.message
            : 'Unable to load the saved lineman name.'
        )
      })

    return () => {
      cancelled = true
    }
  }, [localCode, name])

  useEffect(() => {
    if (!localCode || loadedNamePreferenceFor !== localCode) return
    const timeout = setTimeout(() => {
      AsyncStorage.setItem(
        `@jeevaraksha_lineman_name_${localCode}`,
        linemanName.trim()
      ).catch((error: unknown) => {
        Alert.alert(
          'Name preference not saved',
          error instanceof Error
            ? error.message
            : 'Unable to save the lineman name on this device.'
        )
      })
    }, 300)
    return () => clearTimeout(timeout)
  }, [linemanName, loadedNamePreferenceFor, localCode])

  const feederId =
    selectedFeeder === 'Custom' ? customFeederId.trim() : selectedFeeder
  const activeLocks = feederId
    ? selectActiveLocks(records, localCode, feederId)
    : []
  const lockedByNames = feederId
    ? getLockedByNames(records, localCode, feederId)
    : []
  const myRecords = records.filter(
    (record) =>
      record.linemanName === linemanName.trim() &&
      record.status !== 'REENERGIZED'
  )

  const handleSendRequest = () => {
    if (!linemanName.trim() || !feederId || !feederLine.trim() || !faultMessage.trim()) {
      Alert.alert(
        'Fields required',
        'Please enter your name, feeder ID, feeder line, and fault message.'
      )
      return
    }

    const requestId = createRequest({
      linemanName,
      feederId,
      feederLine,
      issueMessage: faultMessage,
    })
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

  const runRecordAction = (recordId: string, action: () => void) => {
    if (processingActionRef.current) return
    processingActionRef.current = recordId
    setProcessingActionId(recordId)
    try {
      action()
      processingActionTimeout.current = setTimeout(() => {
        processingActionRef.current = null
        processingActionTimeout.current = null
        setProcessingActionId(null)
      }, 400)
    } catch (error) {
      processingActionRef.current = null
      console.error('Unable to update the station proof status:', error)
      Alert.alert(
        'Unable to update proof',
        error instanceof Error ? error.message : 'Please try again.'
      )
      setProcessingActionId(null)
    } finally {
      if (!processingActionTimeout.current) {
        processingActionRef.current = null
      }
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
            <Text style={styles.subheader}>Lineman - {linemanName || 'Line Man'}</Text>
            <Text style={styles.code}>Local Code: {localCode}</Text>
          </View>
          <View
            style={[
              styles.headerActions,
              compactHeader && styles.compactHeaderActions,
            ]}
          >
            <LinemanSOSCard
              linemanName={linemanName}
              feederId={feederId || 'Feeder 1'}
            />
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

      <AnimatedEntrance delay={80}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Report a fault</Text>
        <Text style={styles.label}>Lineman name</Text>
        <TextInput
          accessibilityLabel="Lineman name"
          placeholder="Enter your name"
          placeholderTextColor={colors.muted}
          value={linemanName}
          onChangeText={setLinemanName}
          style={styles.input}
          autoCapitalize="words"
          returnKeyType="next"
        />
        <Text style={styles.label}>Feeder ID</Text>
        <View style={styles.feederOptions}>
          {['Feeder 1', 'Feeder 2', 'Feeder 3', 'Custom'].map((option) => (
            <AnimatedPressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected: selectedFeeder === option }}
              style={[
                styles.feederPill,
                selectedFeeder === option && styles.feederPillSelected,
              ]}
              onPress={() => setSelectedFeeder(option)}
              hoverColor={colors.amber}
            >
              <Text
                style={[
                  styles.feederPillText,
                  selectedFeeder === option && styles.feederPillTextSelected,
                ]}
              >
                {option}
              </Text>
            </AnimatedPressable>
          ))}
        </View>
        {selectedFeeder === 'Custom' && (
          <TextInput
            accessibilityLabel="Custom feeder ID"
            placeholder="Enter custom feeder ID"
            placeholderTextColor={colors.muted}
            value={customFeederId}
            onChangeText={setCustomFeederId}
            style={styles.input}
            autoCapitalize="characters"
          />
        )}
        <View
          accessibilityRole="summary"
          style={[
            styles.lockBadge,
            activeLocks.length > 0
              ? styles.lockedBadge
              : feederId
                ? styles.clearedBadge
                : styles.unselectedBadge,
          ]}
        >
          <Text
            style={[
              styles.lockBadgeText,
              activeLocks.length > 0
                ? styles.lockedBadgeText
                : feederId
                  ? styles.clearedBadgeText
                  : styles.unselectedBadgeText,
            ]}
          >
            {activeLocks.length > 0
              ? `🔒 ${feederId}: ${activeLocks.length} Active Lock${activeLocks.length === 1 ? '' : 's'} (${lockedByNames.join(', ')})`
              : feederId
                ? `🔓 ${feederId}: No Active Locks`
                : 'Enter a custom feeder ID to view its lock status'}
          </Text>
        </View>
        <Text style={styles.label}>Feeder line</Text>
        <TextInput
          placeholder="e.g., F10"
          placeholderTextColor={colors.muted}
          value={feederLine}
          onChangeText={setFeederLine}
          style={styles.input}
          returnKeyType="next"
        />
        <Text style={styles.label}>Fault description</Text>
        <TextInput
          placeholder="Describe the issue"
          placeholderTextColor={colors.muted}
          value={faultMessage}
          onChangeText={setFaultMessage}
          style={[styles.input, styles.multilineInput]}
          autoCapitalize="sentences"
          multiline
        />
        <AnimatedPressable
          style={styles.primaryButton}
          onPress={handleSendRequest}
          hoverColor={colors.amber}
        >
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
              <Text style={styles.recordMeta}>
                Feeder ID: {record.feederId || 'Feeder 1'} · LOTO:{' '}
                {(record.lockStatus || 'PENDING_LOCK').replace('_', ' ')}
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
                        disabled={processingActionId === record.id}
                        style={[
                          styles.approveButton,
                          processingActionId === record.id && styles.disabledButton,
                        ]}
                        hoverColor={colors.emerald}
                        onPress={() => {
                          runRecordAction(record.id, () => {
                            approveDisconnect(record.id)
                            setRejectingRequestId(null)
                          })
                        }}
                      >
                        <Text style={styles.gateButtonText}>
                          {processingActionId === record.id
                            ? 'Saving...'
                            : '✅ APPROVE PHOTO'}
                        </Text>
                      </AnimatedPressable>
                      <AnimatedPressable
                        disabled={processingActionId === record.id}
                        style={[
                          styles.rejectButton,
                          processingActionId === record.id && styles.disabledButton,
                        ]}
                        hoverColor={colors.crimson}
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
                            disabled={processingActionId === record.id}
                            style={styles.reasonButton}
                            hoverColor={colors.crimson}
                            onPress={() =>
                              runRecordAction(record.id, () => {
                                rejectDisconnect(record.id, 'Wrong line disconnected')
                                setRejectingRequestId(null)
                              })
                            }
                          >
                            <Text style={styles.reasonButtonText}>
                              Wrong line disconnected
                            </Text>
                          </AnimatedPressable>
                          <AnimatedPressable
                            disabled={processingActionId === record.id}
                            style={styles.reasonButton}
                            hoverColor={colors.crimson}
                            onPress={() =>
                              runRecordAction(record.id, () => {
                                rejectDisconnect(
                                  record.id,
                                  'Image quality not satisfied'
                                )
                                setRejectingRequestId(null)
                              })
                            }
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
                  hoverColor={colors.amber}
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
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  compactHeaderIdentity: { flex: 0, width: '100%' },
  compactHeaderActions: { alignSelf: 'flex-end' },
  headerIdentity: { flex: 1, flexShrink: 1 },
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
  label: { color: colors.text, fontSize: 14, marginBottom: 6 },
  feederOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  feederPill: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    ...raisedShadow,
  },
  feederPillSelected: {
    backgroundColor: colors.gold,
    borderWidth: 1,
    borderColor: colors.amber,
  },
  feederPillText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  feederPillTextSelected: { color: colors.heading },
  lockBadge: {
    padding: 11,
    marginBottom: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  lockedBadge: { backgroundColor: '#FEF3C7', borderColor: '#FCD34D' },
  clearedBadge: { backgroundColor: '#D1FAE5', borderColor: '#6EE7B7' },
  unselectedBadge: { backgroundColor: colors.surface, borderColor: '#CBD5E1' },
  lockBadgeText: { fontSize: 13, fontWeight: '700' },
  lockedBadgeText: { color: '#92400E' },
  clearedBadgeText: { color: '#047857' },
  unselectedBadgeText: { color: colors.muted },
  input: {
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 16,
    color: colors.heading,
    fontSize: 16,
    marginBottom: 14,
    ...insetSurface,
  },
  multilineInput: { minHeight: 84, textAlignVertical: 'top' },
  primaryButton: {
    backgroundColor: colors.gold,
    padding: 13,
    borderRadius: 16,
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
  primaryButtonText: { color: colors.heading, fontSize: 15, fontWeight: '600' },
  emptyText: { color: colors.muted, textAlign: 'center', paddingVertical: 12 },
  recordCard: {
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    ...raisedShadow,
  },
  recordTitle: { color: colors.amber, fontSize: 16, fontWeight: '600' },
  recordText: { color: colors.text, fontSize: 14, marginTop: 6 },
  recordMeta: { color: colors.muted, fontSize: 12, marginTop: 8 },
  proofSection: { marginTop: 12 },
  approvalGate: { marginTop: 14, gap: 8 },
  approveButton: {
    backgroundColor: colors.emerald,
    padding: 14,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  rejectButton: {
    backgroundColor: colors.crimson,
    padding: 14,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  gateButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  rejectionReasons: { gap: 8, marginTop: 2 },
  reasonButton: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  reasonButtonText: { color: '#B91C1C', fontSize: 14, fontWeight: '600' },
  disabledButton: { opacity: 0.5 },
  waitingCard: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#FEE2E2',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  waitingText: { color: '#991B1B', fontSize: 14, fontWeight: '700' },
  proofTitle: { color: colors.heading, fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 220,
    borderRadius: 16,
    marginTop: 8,
    ...raisedShadow,
  },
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
