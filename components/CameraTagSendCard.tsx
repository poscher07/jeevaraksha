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
import { colors, insetSurface, raisedShadow } from './SoftTheme'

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
      <AnimatedPressable
        style={styles.cameraButton}
        onPress={pickImage}
        hoverColor={colors.emerald}
      >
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
            hoverColor={colors.amber}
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

      <AnimatedPressable
        style={styles.sendButton}
        onPress={handleSend}
        hoverColor={colors.amber}
      >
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
    backgroundColor: colors.surface,
    borderRadius: 16,
    ...raisedShadow,
  },
  cameraButton: {
    backgroundColor: '#10B981',
    padding: 12,
    borderRadius: 16,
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
    borderRadius: 16,
    marginBottom: 12,
    ...raisedShadow,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  chip: {
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    ...raisedShadow,
  },
  chipSelected: {
    backgroundColor: colors.gold,
  },
  chipText: {
    color: colors.heading,
  },
  input: {
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 16,
    color: colors.heading,
    fontSize: 16,
    marginBottom: 12,
    ...insetSurface,
  },
  sendButton: {
    backgroundColor: colors.gold,
    padding: 14,
    borderRadius: 16,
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
    color: colors.heading,
    fontSize: 16,
    fontWeight: '600',
  },
  chipPreview: {
    color: colors.muted,
    fontSize: 12,
    marginBottom: 12,
  },
})