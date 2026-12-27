import React, { useRef, useState } from 'react'
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  Image,
  StyleSheet,
  Platform,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { useGridStore } from '../store/useGridStore'
import { AnimatedPressable } from './AnimatedFeedback'
import { colors, insetSurface, raisedShadow } from './SoftTheme'

const MAX_BASE64_CHARACTERS = 10 * 1024 * 1024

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
  onSend: (data: ConfirmationCardData) => void | Promise<void>
  sendLabel?: string
}) {
  const { name, role } = useGridStore()
  const [image, setImage] = useState<string | null>(null)
  const [photoUri, setPhotoUri] = useState<string | null>(null)
  const [photoBase64, setPhotoBase64] = useState<string | null>(null)
  const [message, setMessage] = useState<string>('')
  const [quickTags, setQuickTags] = useState<string[]>([])
  const [isPicking, setIsPicking] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const pickingRef = useRef(false)
  const submittingRef = useRef(false)
  const quickTagOptions = [
    'Line cleared',
    'Repair complete',
    'Ready for re-energize',
    'Fault resolved',
  ]

  const processAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    const manipulated = await ImageManipulator.manipulate(asset.uri, {
      maxWidth: 1024,
      maxHeight: 1024,
    }).renderAsync()
    const result = await manipulated.saveAsync({
      compress: 0.55,
      format: SaveFormat.JPEG,
      base64: true,
    })
    const imageBytes = result.base64
      ?.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '')
      .replace(/\s/g, '')
    if (!imageBytes) {
      throw new Error('The optimized photo contained no image data.')
    }
    if (imageBytes.length > MAX_BASE64_CHARACTERS) {
      throw new Error('The optimized photo is too large. Please choose another image.')
    }

    const photoDataUri = `data:image/jpeg;base64,${imageBytes}`
    setImage(photoDataUri)
    setPhotoUri(result.uri)
    setPhotoBase64(photoDataUri)
    setPhotoError(null)
  }

  const runImagePicker = async (
    picker: () => Promise<ImagePicker.ImagePickerResult>
  ) => {
    if (pickingRef.current || submittingRef.current) return
    pickingRef.current = true
    setIsPicking(true)
    setPhotoError(null)
    try {
      const result = await picker()
      const asset = result.canceled ? undefined : result.assets?.[0]
      if (asset) await processAsset(asset)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to prepare the photo.'
      console.error('Unable to prepare the confirmation photo:', error)
      setPhotoError(message)
    } finally {
      pickingRef.current = false
      setIsPicking(false)
    }
  }

  const pickFromLibrary = () =>
    runImagePicker(() =>
      ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] })
    )

  const pickFromCamera = () =>
    runImagePicker(async () => {
      const existing = await ImagePicker.getCameraPermissionsAsync()
      const permission = existing.granted
        ? existing
        : await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) {
        throw new Error('Camera access is not available. Choose an existing photo instead.')
      }
      return ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
    })

  const handleSend = async () => {
    if (
      submittingRef.current ||
      pickingRef.current ||
      isPicking ||
      isSubmitting
    ) return
    if (!message.trim()) {
      setPhotoError('Please enter a tagged message.')
      return
    }
    if (!image || !photoUri || !photoBase64) {
      setPhotoError('Please capture or choose a photo before sending.')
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
    submittingRef.current = true
    setIsSubmitting(true)
    setPhotoError(null)
    try {
      await onSend(data)
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unable to save the photo.'
      console.error('Unable to submit the confirmation photo:', error)
      setPhotoError(errorMessage)
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <View style={styles.container}>
      {Platform.OS !== 'web' && (
        <AnimatedPressable
          disabled={isPicking || isSubmitting}
          style={[styles.cameraButton, (isPicking || isSubmitting) && styles.disabledButton]}
          onPress={() => void pickFromCamera()}
          hoverColor={colors.emerald}
        >
          <Text style={styles.cameraButtonText}>
            {image ? 'Retake photo' : 'Open Camera'}
          </Text>
        </AnimatedPressable>
      )}
      <AnimatedPressable
        disabled={isPicking || isSubmitting}
        style={[styles.libraryButton, (isPicking || isSubmitting) && styles.disabledButton]}
        onPress={() => void pickFromLibrary()}
        hoverColor={colors.emerald}
      >
        <Text style={styles.cameraButtonText}>
          {Platform.OS === 'web' ? 'Choose photo' : 'Choose existing photo'}
        </Text>
      </AnimatedPressable>

      {isPicking && (
        <View style={styles.processingRow}>
          <ActivityIndicator color={colors.emerald} />
          <Text style={styles.processingText}>Preparing photo...</Text>
        </View>
      )}

      {image && <Image source={{ uri: image }} style={styles.preview} />}
      {!!photoError && <Text style={styles.errorText}>{photoError}</Text>}

      <View style={styles.chipsContainer}>
        {quickTagOptions.map((tag) => (
          <AnimatedPressable
            disabled={isPicking || isSubmitting}
            key={tag}
            style={[
              styles.chip,
              quickTags.includes(tag) && styles.chipSelected,
            ]}
            hoverColor={colors.amber}
            onPress={() => {
                if (isPicking || isSubmitting) return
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
        editable={!isPicking && !isSubmitting}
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
        disabled={isPicking || isSubmitting}
        style={[
          styles.sendButton,
          (isPicking || isSubmitting) && styles.disabledButton,
        ]}
        onPress={() => void handleSend()}
        hoverColor={colors.amber}
      >
        <Text style={styles.sendButtonText}>
          {isSubmitting ? 'Saving...' : sendLabel || '✅ CONFIRM & SEND'}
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
  libraryButton: {
    backgroundColor: '#10B981',
    padding: 12,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  disabledButton: { opacity: 0.5 },
  processingRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  processingText: { color: colors.text, fontWeight: '700' },
  errorText: { color: '#B91C1C', fontSize: 13, marginBottom: 10 },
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