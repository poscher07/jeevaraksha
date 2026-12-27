import React, { useState } from 'react'
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { AnimatedPressable } from '../components/AnimatedFeedback'
import { colors, raisedShadow } from '../components/SoftTheme'
import { useGridStore } from '../store/useGridStore'
import type { SafetyProof } from '../types/grid'
import type { SOSAlert } from '../types/sos'
import { generatePdfReport } from '../utils/generatePdfReport'

function getRecordDateLabel(requestedAt: string, storedLabel: string) {
  const recordDate = new Date(requestedAt)
  if (Number.isNaN(recordDate.getTime())) return storedLabel

  const today = new Date()
  const recordDay = Date.UTC(
    recordDate.getFullYear(),
    recordDate.getMonth(),
    recordDate.getDate()
  )
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const daysAgo = Math.round((todayDay - recordDay) / 86_400_000)

  if (daysAgo === 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  return storedLabel || recordDate.toLocaleDateString()
}

function getLockStatusLabel(
  lockStatus: string | undefined,
  status: string
) {
  if (lockStatus === 'ACTIVE_LOCK') return 'Active Lock'
  if (lockStatus === 'RELEASED') return 'Released'
  if (lockStatus === 'PENDING_LOCK') return 'Pending Lock'
  if (status === 'DISCONNECTED_APPROVED') return 'Active Lock'
  if (status === 'WORK_COMPLETED' || status === 'REENERGIZED') return 'Released'
  return 'Pending Lock'
}

function ProofDetails({
  title,
  proof,
}: {
  title: string
  proof?: SafetyProof
}) {
  const photoUri = proof?.photoBase64 || proof?.photoUri

  return (
    <View style={styles.proofSection}>
      <Text style={styles.proofTitle}>{title}</Text>
      {proof ? (
        <>
          {photoUri && (
            <Image
              source={{ uri: photoUri }}
              style={styles.proofPhoto}
              resizeMode="cover"
            />
          )}
          <Text style={styles.meta}>{proof.taggedMessage}</Text>
          <Text style={styles.meta}>
            {new Date(proof.timestamp).toLocaleString()}
          </Text>
        </>
      ) : (
        <Text style={styles.meta}>Not submitted</Text>
      )}
    </View>
  )
}

export default function RecordsScreen() {
  const router = useRouter()
  const { records, localCode, name, sosAlerts } = useGridStore()
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      await generatePdfReport(records, localCode, name, sosAlerts)
    } catch (error) {
      Alert.alert(
        'Export failed',
        error instanceof Error ? error.message : 'Unable to create the PDF report.'
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AnimatedPressable
        style={styles.backButton}
        onPress={() => router.back()}
        hoverColor={colors.amber}
      >
        <Text style={styles.backText}>Back</Text>
      </AnimatedPressable>
      <Text style={styles.title}>Safety Records</Text>
      <Text style={styles.subtitle}>Station local code: {localCode || 'Not set'}</Text>

      <Text style={styles.sectionTitle}>Emergency SOS Alerts</Text>
      {sosAlerts.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.body}>No emergency alerts have been recorded.</Text>
        </View>
      ) : (
        sosAlerts.map((alert) => <SosRecordCard key={alert.id} alert={alert} />)
      )}

      {records.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.emptyTitle}>No records yet</Text>
          <Text style={styles.body}>
            Fault reports submitted from the lineman dashboard will appear here.
          </Text>
        </View>
      ) : (
        records.map((record) => (
          <View key={record.id} style={styles.card}>
            <Text style={styles.recordTitle}>
              {record.feederLine} · {record.status.replaceAll('_', ' ')}
            </Text>
            <Text style={styles.body}>{record.issueMessage}</Text>
            <Text style={styles.meta}>Feeder ID: {record.feederId || 'Feeder 1'}</Text>
            <Text style={styles.meta}>
              Lineman: {record.linemanName || 'Line Man'}
            </Text>
            <Text style={styles.meta}>
              LOTO Lock/Released: {getLockStatusLabel(record.lockStatus, record.status)}
            </Text>
            {record.disconnectProof?.powerHouseOperator && (
              <Text style={styles.meta}>
                Power House Operator: {record.disconnectProof.powerHouseOperator}
              </Text>
            )}
            <Text style={styles.meta}>
              Date: {getRecordDateLabel(record.requestedAt, record.dateLabel)}
            </Text>
            <Text style={styles.meta}>
              Requested: {new Date(record.requestedAt).toLocaleTimeString()}
            </Text>
            {record.reenergizedAt && (
              <Text style={styles.meta}>
                Re-energized: {new Date(record.reenergizedAt).toLocaleString()}
              </Text>
            )}
            <ProofDetails
              title="Power House Disconnect Photo"
              proof={record.disconnectProof}
            />
            <ProofDetails
              title="Lineman Completion Photo"
              proof={record.completionProof}
            />
            {(record.rejectionHistory?.length || record.rejectionReason) && (
              <View style={styles.rejectionHistory}>
                <Text style={styles.rejectionHistoryTitle}>
                  Disconnect photo rejection history
                </Text>
                {(record.rejectionHistory?.length
                  ? record.rejectionHistory
                  : [
                      {
                        reason: record.rejectionReason || 'No reason provided',
                        rejectedAt: record.rejectedAt || '',
                      },
                    ]
                ).map((rejection, index) => (
                  <View
                    key={`${record.id}-${rejection.rejectedAt}-${index}`}
                    style={styles.rejectionEntry}
                  >
                    <Text style={styles.meta}>Reason: {rejection.reason}</Text>
                    {!!rejection.rejectedAt && (
                      <Text style={styles.meta}>
                        Rejected: {new Date(rejection.rejectedAt).toLocaleString()}
                      </Text>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        ))
      )}

      <AnimatedPressable
        accessibilityRole="button"
        disabled={exporting}
        style={[styles.exportButton, exporting && styles.disabledButton]}
        onPress={handleExport}
        hoverColor={colors.amber}
      >
        <Text style={styles.exportText}>
          {exporting ? 'Preparing report...' : 'Export PDF report'}
        </Text>
      </AnimatedPressable>
    </ScrollView>
  )
}

function SosRecordCard({ alert }: { alert: SOSAlert }) {
  const reason =
    alert.triggerType === 'FALL_IMPACT'
      ? 'Fall Impact Detected'
      : alert.triggerType === 'TIMER_OVERDUE'
        ? 'Work Timer Overdue'
        : 'Manual/Spotter SOS'
  const openMap = () => {
    if (alert.latitude === undefined || alert.longitude === undefined) return
    Linking.openURL(
      `https://maps.google.com/?q=${alert.latitude},${alert.longitude}`
    ).catch((error: unknown) => {
      Alert.alert(
        'Map unavailable',
        error instanceof Error ? error.message : 'Unable to open Google Maps.'
      )
    })
  }

  return (
    <View style={styles.card}>
      <Text style={styles.recordTitle}>SOS · {reason}</Text>
      <Text style={styles.meta}>Lineman: {alert.linemanName}</Text>
      <Text style={styles.meta}>Spotter: {alert.spotterName || 'Not provided'}</Text>
      <Text style={styles.meta}>Feeder ID: {alert.feederId}</Text>
      <Text style={styles.meta}>Status: {alert.status}</Text>
      <Text style={styles.meta}>Triggered: {new Date(alert.createdAt).toLocaleString()}</Text>
      {alert.acknowledgedAt && (
        <Text style={styles.meta}>
          Acknowledged: {new Date(alert.acknowledgedAt).toLocaleString()}
        </Text>
      )}
      <Text style={styles.meta}>
        GPS:{' '}
        {alert.latitude !== undefined && alert.longitude !== undefined
          ? `${alert.latitude.toFixed(6)}, ${alert.longitude.toFixed(6)}`
          : 'Unavailable'}
      </Text>
      {alert.latitude !== undefined && alert.longitude !== undefined && (
        <AnimatedPressable style={styles.mapButton} onPress={openMap}>
          <Text style={styles.mapText}>Open in Google Maps</Text>
        </AnimatedPressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  content: {
    padding: 20,
    paddingTop: 48,
    paddingBottom: 112,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    overflow: 'visible',
  },
  backButton: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.amber, fontSize: 16, fontWeight: '600' },
  title: {
    color: colors.heading,
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 12,
  },
  sectionTitle: { color: colors.heading, fontSize: 20, fontWeight: '800', marginBottom: 10 },
  subtitle: { color: colors.text, fontSize: 14, marginTop: 6, marginBottom: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    ...raisedShadow,
  },
  emptyTitle: { color: colors.heading, fontSize: 18, fontWeight: '600' },
  recordTitle: { color: colors.amber, fontSize: 18, fontWeight: '600' },
  body: { color: colors.text, fontSize: 15, marginTop: 8 },
  meta: { color: colors.muted, fontSize: 13, marginTop: 8 },
  proofSection: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    marginTop: 14,
    paddingTop: 12,
  },
  rejectionHistory: {
    borderTopWidth: 1,
    borderTopColor: '#FCA5A5',
    marginTop: 14,
    paddingTop: 12,
  },
  rejectionHistoryTitle: { color: colors.crimson, fontSize: 14, fontWeight: '700' },
  rejectionEntry: { marginTop: 6 },
  proofTitle: { color: colors.heading, fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 190,
    borderRadius: 16,
    marginTop: 8,
    ...raisedShadow,
  },
  exportButton: {
    backgroundColor: colors.gold,
    padding: 15,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 8,
    ...raisedShadow,
  },
  disabledButton: { opacity: 0.6 },
  exportText: { color: colors.heading, fontSize: 16, fontWeight: '600' },
  mapButton: { backgroundColor: '#DBEAFE', padding: 12, borderRadius: 12, alignItems: 'center', marginTop: 12 },
  mapText: { color: '#1D4ED8', fontWeight: '800' },
})