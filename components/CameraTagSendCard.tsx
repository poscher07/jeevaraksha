import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useStore } from '../store/useGridStore'

export default function CameraTagSendCard({ onSend }: { onSend: (data: {
  photoUri: string
  base64: string
  message: string
  timestamp: string
  role: 'line-man' | 'power-house' | null
  name: string
}) => void }) {
  const router = useRouter()
  const { localCode, name, role } = useGridStore()
  const [image, setImage] = useState<string | null>(null)
  const [base64, setBase64] = useState<string>('')
  const [message, setMessage] = useState<string>('')
  const [quickTags, setQuickTags] = useState<string[]>([])
  const [quickTagOptions, setQuickTagOptions] = useState<string[]>([
    'Line cleared',
    'Repair complete',
    'Ready for re-energize',
    'Fault resolved',
  ])

  const pickImage = async () => {
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      base64: true,
    })

    if (!result.canceled) {
      setImage(result.uri!)
      setBase64(result.base64!)
    }
  }

  const handleSend = () => {
    if (!message.trim()) {
      Alert.alert('Message required', 'Please enter a tagged message')
      return
    }
    if (!image) {
      Alert.alert('Image required', 'Please capture a photo first')
      return
    }
    const data = {
      photoUri: image,
      base64,
      message: message.trim(),
      timestamp: new Date().toISOString(),
      role: role,
      name: name,
    }
    onSend(data)
  }

  return (
    <View style={styles.container}>
      {/* Camera Preview Section */}
      {image && <Image source={{ uri: image }} style={styles.preview} />}

      {/* Quick Tag Chips */}
      <View style={styles.chipsContainer}>
        {quickTagOptions.map((tag) => (
          <TouchableOpacity
            key={tag}
            style={[
              styles.chip,
              quickTags.includes(tag) && styles.chipSelected,
            ]}
            onPress={() => {
              if (quickTags.includes(tag)) {
                setQuickTags(quickTags.filter((t) => t !== tag))
              } else {
                setQuickTags([...quickTags, tag])
              }
            }}
          >
            <Text style={styles.chipText}>{tag}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Message Input */}
      <TextInput
        placeholder="Add a confirmation message..."
        value={message}
        onChangeText={setMessage}
        style={styles.input}
        returnKeyType="done
      />
      {message && quickTags.length > 0 && (
        <Text style={styles.chipPreview}>
          Tags: {quickTags.join(', ')}
        </Text>
      )}

      {/* Confirm & Send Button */}
      <TouchableOpacity style={styles.sendButton} onPress={handleSend}>
        <Text style={styles.sendButtonText}>✅ CONFIRM & SEND</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: '#0f172a',
  },
  preview: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    marginBottom: 12,
  },
  chipsContainer: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  chip: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    fontSize: 12,
  },
  chipSelected: {
    backgroundColor: '#111827',
  },
  chipText: {
    color: '#111827',
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 12,
    borderRadius: 6,
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 12,
  },
  sendButton: {
    backgroundColor: '#F59E0B',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  sendButtonText: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '600',
  },
  chipPreview: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 12,
  },
})