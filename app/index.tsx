import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Dimensions,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useRouter } from 'expo-router'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { colors, raisedShadow } from '../components/SoftTheme'
import { useGridStore } from '../store/useGridStore'

const { width: SCREEN_WIDTH } = Dimensions.get('window')

export default function WelcomeScreen() {
  const router = useRouter()
  const restoreLastSession = useGridStore((state) => state.restoreLastSession)
  const [sessionChecked, setSessionChecked] = useState(false)

  useEffect(() => {
    let cancelled = false
    void restoreLastSession()
      .then((session) => {
        if (cancelled) return
        if (session) {
          router.replace(
            session.role === 'line-man'
              ? '/lineman-dashboard'
              : '/powerhouse-dashboard'
          )
          return
        }
        setSessionChecked(true)
      })
      .catch((error: unknown) => {
        console.error('Unable to restore the saved login session:', error)
        if (!cancelled) setSessionChecked(true)
      })

    return () => {
      cancelled = true
    }
  }, [restoreLastSession, router])

  const handleLoginPress = () => {
    router.push('/role-select')
  }

  if (!sessionChecked) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.amber} />
      </View>
    )
  }

  return (
    <View style={styles.overlay}>
        <AnimatedEntrance style={styles.content}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.branding}>JEEVA RAKSHA</Text>
          <Text style={styles.subtitle}>Line & Substation Safety Handshake</Text>
          <AnimatedPressable
            style={styles.loginButton}
            onPress={handleLoginPress}
            hoverColor={colors.amber}
          >
            <Text style={styles.loginButtonText}>LOGIN</Text>
          </AnimatedPressable>
        </AnimatedEntrance>
    </View>
  )
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  content: {
    paddingHorizontal: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 480,
  },
  logo: {
    width: 176,
    height: 176,
    marginBottom: 16,
    borderRadius: 16,
    ...raisedShadow,
  },
  branding: {
    fontSize: Math.min(42, SCREEN_WIDTH * 0.09),
    fontWeight: 'bold',
    color: colors.heading,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: colors.text,
    textAlign: 'center',
    marginBottom: 30,
  },
  loginButton: {
    backgroundColor: colors.gold,
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FCD34D',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 18,
    elevation: 10,
    ...raisedShadow,
  },
  loginButtonText: {
    color: colors.heading,
    fontSize: 18,
    fontWeight: '600',
  },
})