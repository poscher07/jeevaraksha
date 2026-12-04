import React, { useState } from 'react'
import {
  View,
  Text,
  TextInput,
  Image,
  StyleSheet,
  Alert,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as FileSystem from 'expo-file-system/legacy'
import { useGridStore } from '../store/useGridStore'
import { AnimatedPressable } from './AnimatedFeedback'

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
  sendLabel,
}: {
  onSend: (data: ConfirmationCardData) => void
  sendLabel?: string
}) {
  const { name, role } = useGridStore()
  const [image, setImage] = useState<string | null>(null)
  const [photoUri, setPhotoUri] = useState<string | null>(null)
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

      setImage(null)
      setPhotoUri(null)
      setPhotoBase64(null)
      const result = await ImagePicker.launchCameraAsync({
        quality: 0.85,
        base64: true,
      })
      const asset = result.canceled ? undefined : result.assets?.[0]
      if (asset) {
        const base64 =
          asset.base64?.trim() ||
          (
            await FileSystem.readAsStringAsync(asset.uri, {
              encoding: FileSystem.EncodingType.Base64,
            })
          ).trim()
        const imageBytes = base64
          .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
          .replace(/\s/g, '')
        if (!imageBytes) {
          throw new Error('The captured photo contained no image data.')
        }

        const photoDataUri = `data:image/jpeg;base64,${imageBytes}`
        setImage(photoDataUri)
        setPhotoUri(asset.uri)
        setPhotoBase64(photoDataUri)
      }
    } catch (error) {
      Alert.alert(
        'Unable to read photo',
        error instanceof Error ? error.message : 'Please try again.'
      )
    }
  }

  const handleSend = () => {
    if (!message.trim()) {
      Alert.alert('Message required', 'Please enter a tagged message')
      return
    }
    if (!image || !photoUri || !photoBase64) {
      Alert.alert('Image required', 'Please capture a photo before sending.')
      return
    }
    const data: ConfirmationCardData = {
      photoUri,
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
      <AnimatedPressable style={styles.cameraButton} onPress={pickImage}>
        <Text style={styles.cameraButtonText}>
          {image ? 'Retake photo' : 'Open Camera'}
        </Text>
      </AnimatedPressable>

      {image && <Image source={{ uri: image }} style={styles.preview} />}

      <View style={styles.chipsContainer}>
        {quickTagOptions.map((tag) => (
          <AnimatedPressable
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
          </AnimatedPressable>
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

      <AnimatedPressable style={styles.sendButton} onPress={handleSend}>
        <Text style={styles.sendButtonText}>
          {sendLabel || '✅ CONFIRM & SEND'}
        </Text>
      </AnimatedPressable>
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
    borderWidth: 1,
    borderColor: '#6EE7B7',
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 5,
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
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 6,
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