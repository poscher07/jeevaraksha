import { Platform } from 'react-native'
import * as Location from 'expo-location'

export interface SafeLocation {
  latitude?: number
  longitude?: number
}

const withTimeout = <T>(promise: Promise<T>, timeoutMs: number) =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Location request timed out.')), timeoutMs)
    }),
  ])

export async function getSafeLiveLocation(): Promise<SafeLocation> {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) return {}
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0,
        })
      })
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }
    }

    const permission = await Location.getForegroundPermissionsAsync()
    const result =
      permission.status === 'granted'
        ? permission
        : await Location.requestForegroundPermissionsAsync()
    if (result.status !== 'granted') return {}

    try {
      const position = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        5000
      )
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }
    } catch {
      const lastKnown = await withTimeout(
        Location.getLastKnownPositionAsync(),
        1000
      ).catch(() => null)
      return lastKnown
        ? {
            latitude: lastKnown.coords.latitude,
            longitude: lastKnown.coords.longitude,
          }
        : {}
    }
  } catch {
    return {}
  }
}

export async function checkLocationPermissionOnce(): Promise<void> {
  if (Platform.OS === 'web') return
  try {
    const permission = await Location.getForegroundPermissionsAsync()
    if (permission.status !== 'granted') {
      await Location.requestForegroundPermissionsAsync()
    }
  } catch {
    // SOS remains available without location access.
  }
}
