import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useStore } from '../store/useGridStore'
import CameraTagSendCard from '../components/CameraTagSendCard'

export default function LineManDashboard() {
  const router = useRouter()
  const { name, localCode } = useGridStore()
  const [feederLine, setFeederLine] = useState<string>('')
  const [faultMessage, setFaultMessage] = useState<string>('')
  const [cameraVisible, setCameraVisible] = useState(false)
  const [sendCardData, setSendCardData] = useState<any>(null)

  const handleSendRequest = () => {
    if (!feederLine.trim() || !faultMessage.trim()) {
      Alert.alert('Fields required', 'Please enter feeder line and fault message')
      return
    }
    // Navigate to simulate receiving alert at power house
    router.push('/powerhouse-dashboard')
  }

  const handleCameraTagSend = (data: any) => {
    setSendCardData(data)
    // In real app, this would send data to the power house system
    Alert.alert('Sent', 'Confirmation sent to Power House Holder')
    setCameraVisible(false)
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Jeeva Raksha</Text>
        <Text style={styles.subheader}>Lineman - {name}</Text>
        <Text style={styles.code}>Local Code: {localCode}</Text>
      </View>

      {/* Step 1: Feeder Line & Fault Message */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Step 1: Report Fault</Text>
        <View style={styles.inputRow}>
          <Text style={styles.label}>Feeder Line</Text>
          <TextInput
            placeholder="e.g., F10, F11, F12"
            value={feederLine}
            onChangeText={setFeederLine}
            style={styles.input}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.inputRow}>
          <Text style={styles.label}>Fault Message</Text>
          <TextInput
            placeholder="e.g., Tree fallen on F12"
            value={faultMessage}
            onChangeText={setFaultMessage}
            style={styles.input}
            autoCapitalize="sentences"
          />
        </View>
        <TouchableOpacity style={styles.btn} onPress={handleSendRequest}>
          <Text style={styles.btnText}>Send Request</Text>
        </TouchableOpacity>
      </View>

      {/* Step 2: Power House Disconnect Camera Photo */}
      {cameraVisible && (
        <CameraTagSendCard onSend={handleCameraTagSend} />
      )}

      {/* Step 3: Camera Capture Button */}
      <TouchableOpacity style={styles.cameraBtn} onPress={() => setCameraVisible(true)}>
        <Text style={styles.cameraBtnText}>
          Capture Line Condition Photo
        </Text>
      </TouchableOpacity>

      {/* Step 4: Confirm & Send (simulated - would receive from Power House) */}
      {sendCardData && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Step 4: Power House Confirmation</Text>
          <Text style={styles.confirmInfo}>
            Photo received from Power House Holder tagged:{" "}
            {sendCardData.message} at{" "}
            {new Date(sendCardData.timestamp).toLocaleTimeString()}
          </Text>
          <Text style={styles.confirmInfo}>Line status: {sendCardData.message}</Text>
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  content: {
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    color: '#F59E0B',
    fontWeight: 'bold',
  },
  subheader: {
    fontSize: 16,
    color: '#FFFFFF',
    marginTop: 4,
  },
  code: {
    color: '#94A3B8',
    fontSize: 14,
    marginTop: 2,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
    borderRadius: 8,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    color: '#F59E0B',
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 12,
    borderRadius: 6,
    marginBottom: 12,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 14,
    marginRight: 8,
  },
  input: {
    flex: 1,
    backgroundColor: 'transparent',
    color: '#FFFFFF',
    fontSize: 16,
  },
  btn: {
    backgroundColor: '#F59E0B',
    padding: 12,
    borderRadius: 6,
    alignItems: 'center',
    marginTop: 8,
  },
  btnText: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '600',
  },
  cameraBtn: {
    backgroundColor: '#10B981',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  cameraBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmInfo: {
    color: '#CCCCCC',
    fontSize: 14,
    marginBottom: 4,
  },
})