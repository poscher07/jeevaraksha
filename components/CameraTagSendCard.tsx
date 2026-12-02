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
import * as ImagePicker from 'expo-image-picker'
import { useGridStore } from '../store/useGridStore'

export interface ConfirmationCardData {
  photoUri: string
  photoBase64: string
  message: string
  timestamp: string
  role: 'line-man' | 'power-house' | null
  name: string
}

export default function CameraTagSendCard({
  onSend,
}: {
  onSend: (data: ConfirmationCardData) => void
}) {
  const { name, role } = useGridStore()
  const [image, setImage] = useState<string | null>(null)
  const [photoBase64, setPhotoBase64] = useState<string | null>(null)
  const [message, setMessage] = useState<string>('')
  const [quickTags, setQuickTags] = useState<string[]>([])
  const quickTagOptions = [
    'Line cleared',
    'Repair complete',
    'Ready for re-energize',
    'Fault resolved',
  ]

  const pickImage = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) {
        Alert.alert('Camera permission required', 'Allow camera access to capture a confirmation photo.')
        return
      }

      const result = await ImagePicker.launchCameraAsync({
        quality: 0.6,
        base64: true,
      })
      const asset = result.canceled ? undefined : result.assets?.[0]
      if (asset) {
        setImage(asset.uri)
        const base64 = asset.base64
        const mimeType = asset.mimeType || 'image/jpeg'
        setPhotoBase64(
          base64 ? `data:${mimeType};base64,${base64}` : null
        )
      }
    } catch (error) {
      Alert.alert(
        'Unable to open camera',
        error instanceof Error ? error.message : 'Please try again.'
      )
    }
  }

  const handleSend = () => {
    if (!message.trim()) {
      Alert.alert('Message required', 'Please enter a tagged message')
      return
    }
    if (!image || !photoBase64) {
      Alert.alert('Image required', 'Please capture a photo before sending.')
      return
    }
    const data: ConfirmationCardData = {
      photoUri: image,
      photoBase64,
      message: message.trim(),
      timestamp: new Date().toISOString(),
      role: role,
      name: name,
    }
    onSend(data)
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.cameraButton} onPress={pickImage}>
        <Text style={styles.cameraButtonText}>
          {image ? 'Retake photo' : 'Capture photo'}
        </Text>
      </TouchableOpacity>

      {image && <Image source={{ uri: image }} style={styles.preview} />}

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

      <TextInput
        placeholder="Add a confirmation message..."
        value={message}
        onChangeText={setMessage}
        style={styles.input}
        returnKeyType="done"
      />
      {message && quickTags.length > 0 && (
        <Text style={styles.chipPreview}>
          Tags: {quickTags.join(', ')}
        </Text>
      )}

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
  cameraButton: {
    backgroundColor: '#10B981',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  cameraButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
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