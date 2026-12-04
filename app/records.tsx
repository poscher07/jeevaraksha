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
import { useGridStore } from '../store/useGridStore'
import type { SafetyProof } from '../types/grid'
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
  const { records, localCode, name } = useGridStore()
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    setExporting(true)
    try {
      await generatePdfReport(records, localCode, name)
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
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>
      <Text style={styles.title}>Safety Records</Text>
      <Text style={styles.subtitle}>Station local code: {localCode || 'Not set'}</Text>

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
            <Text style={styles.meta}>Lineman: {record.linemanName}</Text>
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

      <TouchableOpacity
        accessibilityRole="button"
        disabled={exporting}
        style={[styles.exportButton, exporting && styles.disabledButton]}
        onPress={handleExport}
      >
        <Text style={styles.exportText}>
          {exporting ? 'Preparing report...' : 'Export PDF report'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20, paddingTop: 48 },
  backButton: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: '#F59E0B', fontSize: 16, fontWeight: '600' },
  title: {
    color: '#F59E0B',
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 12,
  },
  subtitle: { color: '#94A3B8', fontSize: 14, marginTop: 6, marginBottom: 20 },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  emptyTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  recordTitle: { color: '#F59E0B', fontSize: 18, fontWeight: '600' },
  body: { color: '#FFFFFF', fontSize: 15, marginTop: 8 },
  meta: { color: '#94A3B8', fontSize: 13, marginTop: 8 },
  proofSection: {
    borderTopWidth: 1,
    borderTopColor: '#334155',
    marginTop: 14,
    paddingTop: 12,
  },
  rejectionHistory: {
    borderTopWidth: 1,
    borderTopColor: '#7F1D1D',
    marginTop: 14,
    paddingTop: 12,
  },
  rejectionHistoryTitle: { color: '#FCA5A5', fontSize: 14, fontWeight: '700' },
  rejectionEntry: { marginTop: 6 },
  proofTitle: { color: '#F59E0B', fontSize: 14, fontWeight: '600' },
  proofPhoto: {
    width: '100%',
    height: 190,
    borderRadius: 8,
    marginTop: 8,
  },
  exportButton: {
    backgroundColor: '#F59E0B',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  disabledButton: { opacity: 0.6 },
  exportText: { color: '#111827', fontSize: 16, fontWeight: '600' },
})