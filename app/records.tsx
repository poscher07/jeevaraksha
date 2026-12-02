import React, { useState, useEffect } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Button,
  FlatList,
  Image,

const styles = StyleSheet.create({
  recordCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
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
  photoLabel: { color: '#94A3B8', fontSize: 12, marginBottom: 4, display: 'block' },
  photoThumb: { width: 80, height: 60, borderRadius: 4, marginTop: 4 },
})
} from 'react-native'
import { useRouter } from 'expo/router'
import { useStore } from '../store/useGridStore'
import { generatePdfReport } from '../utils/generatePdfReport'

export default function RecordsScreen() {
  const router = useRouter()
  const { name, localCode } = useGridStore()
  const [records, setRecords] = useState([])
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)

  useEffect(() => {
    const mockRecords = [
      {
        id: '1',
        linemanName: 'Ramesh Kumar',
        operatorName: 'Power House Operator',
        lineNumber: 'F12',
        issueMessage: 'Tree fallen on F12',
        requestTimestamp: new Date(Date.now() - 3600000).toISOString(),
        disconnectPhoto:
          'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgcHJlc2VydmF0aW9uPSJub25lIj48cmVjdCB4PSI1MCUiIHk9IjUwIiBmaWxsPSIjZmZmIiBmaWxsLXJ1bGU9ImVub3BlbmFtZSIgLz48dGV4dCB4PSI1MCUiIHk9IjUwIiBtYXJrZXJOdW1iPSJxdWVyeSIgZmlsbD0iIzMwIiB0ZXh0LW FuY2hvcj0ibWlkZGxlIiB4bWw6IG1hdGNoZXZpY2U/Ij48dGV4dCB4PSI1MCUiIHk9IjUwIiBtYXJrZXJOudW1iPSJwYXRoIiBkPSJNMTAwIDEwaDE4IiBmaWxsPSIjMDAwIiB0ZXh0LW FuY2hvcj0ibWlkZGxlIiB4bWw6IG1hdGNoZXZpY2U/Ij5DYWxsc2lJbmR1Y karteniPhuZm5lci1eyJ0ZXh0LW FuY2hvcj0iY2h1bmsiIHN0cm9rZT0iIzAwIiB0ZXh0LW1pdGVyPSJmbGVldCIgLz48cmVjdCB4PSI1MCUiIHk9IjUwIiBmaWxsPSIjMDAwIiBmaWxsLXJ1bGU9ImVuZ2xlIiAiPjwvcGF0aGxlbMD8=',
      },
      {
        id: '2',
        linemanName: 'Suresh Patel',
        operatorName: 'Power House Operator',
        lineNumber: 'F15',
        issueMessage: 'Transformer overheating',
        requestTimestamp: new Date(Date.now() - 7200000).toISOString(),
        disconnectPhoto:
          'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgcHJlc2VydmF0aW9uPSJub25lIj48cmVjdCB4PSI1MCUiIHk9IjUwIiBmaWxsPSIjZmZmIiBmaWxsLXJ1bGU9ImVub3BlbmFtZSIgLz48dGV4dCB4PSI1MCUiIHk9IjUwIiBtYXJrZXJOdW1iPSJxdWVyeSIgZmlsbD0iIzMwIiB0ZXh0LW FuY2hvcj0ibWlkZGxlIiB4bWw6IG1hdGNoZXZpY2U/Ij48dGV4dCB4PSI1MCUiIHk9IjUwIiBtYXJrZXJOudW1iPSJwYXRoIiBkPSJNMTAwIDEwaDE4IiBmaWxsPSIjMDAwIiB0ZXh0LW FuY2hvcj0ibWlkZGxlIiB4bWw6IG1hdGNoZXZpY2U/Ij5DYWxsc2lJbmR1Y karteniPhuZm5lci1eyJ0ZXh0LW FuY2hvcj0iY2h1bmsiIHN0cm9rZT0iIzAwIiB0ZXh0LW1pdGVyPSJmbGVldCIgLz48cmVjdCB4PSI1MCUiIHk9IjUwIiBmaWxsPSIjMDAwIiBmaWxsLXJ1bGU9ImVuZ2xlIiAiPjwvcGF0aGxlbMD8=',
      },
    ]
    setRecords(mockRecords)
  }, [localCode])

  const handleGeneratePdf = async () => {
    setIsGeneratingPdf(true)
    try {
      await generatePdfReport(records, localCode, name)
    } catch (error) {
      Alert.alert('Error', 'Failed to generate PDF')
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#0f172a' }}
      contentContainerStyle={{ padding: 20 }}
    >
      <Button
        title={'📄 Download PDF Report'}
        onPress={handleGeneratePdf}
        disabled={isGeneratingPdf}
        color={'#F59E0B'}
      />

      <View
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          padding: 16,
          borderRadius: 8,
          marginBottom: 20,
        }}
      >
        <Text style={{ fontSize: 20, color: '#F59E0B', fontWeight: 'bold' }}>
          Station Records - Local Code: {localCode}</Text>
        <Text style={{ fontSize: 14, color: '#FFFFFF', marginTop: 4 }}>
          Power House Holder: {name}</Text>
        </Text>
      </View>

      {records.length === 0 ? (
        <Text
          style={{
            color: '#64748B',
            fontSize: 16,
            textAlign: 'center',
            marginVertical: 20,
          }}
        >
          No records found
        </Text>
      ) : (
        <FlatList
          data={records}
          renderItem={({ item }) => (
            <View key={item.id} style={styles.recordCard}>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Lineman:</Text>
                <Text style={styles.value}>{item.linemanName}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Operator:</Text>
                <Text style={styles.value}>{item.operatorName}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Line:</Text>
                <Text style={styles.value}>{item.lineNumber}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Issue:</Text>
                <Text style={styles.value}>{item.issueMessage}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.label}>Request:</Text>
                <Text style={styles.value}>
                  {new Date(item.requestTimestamp).toLocaleString()}
                </Text>
              </View>
              <View>
                <Text style={styles.photoLabel}>Disconnect Photo:</Text>
                <Image
                  source={{ uri: item.disconnectPhoto }}
                  style={styles.photoThumb}
                />
              </View>
            </View>
          )}
          keyExtractor={(item) => item.id}
        />
      )}
    </ScrollView>
  )
}