import React, { useState } from 'react'
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useGridStore } from '../store/useGridStore'
import { generatePdfReport } from '../utils/generatePdfReport'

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
            <Text style={styles.meta}>
              {new Date(record.requestedAt).toLocaleString()}
            </Text>
            {record.disconnectProof && (
              <Text style={styles.meta}>
                Disconnect proof: {record.disconnectProof.taggedMessage}
              </Text>
            )}
            {record.completionProof && (
              <Text style={styles.meta}>
                Completion proof: {record.completionProof.taggedMessage}
              </Text>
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