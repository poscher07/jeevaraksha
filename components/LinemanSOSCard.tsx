import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native'
import { Accelerometer } from 'expo-sensors'
import { setAudioModeAsync, useAudioPlaylist } from 'expo-audio'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { AnimatedPressable } from './AnimatedFeedback'
import {
  colors,
  headerActionSurface,
  insetSurface,
  raisedShadow,
} from './SoftTheme'
import { useGridStore } from '../store/useGridStore'
import type { SOSTriggerType } from '../types/sos'
import { startBrowserAlarmTone } from '../utils/browserAlarm'
import { getSafeLiveLocation } from '../utils/location'

const alarmTone = require('../assets/sos-tone.wav')
const ALERT_WINDOW_MS = 5 * 60 * 1000
const CONFIRM_WINDOW_MS = 60 * 1000

type SafetyTimerMinutes = 1 | 15 | 30 | 45

export default function LinemanSOSCard({
  linemanName,
  feederId,
}: {
  linemanName: string
  feederId: string
}) {
  const createSosAlert = useGridStore((state) => state.createSosAlert)
  const player = useAudioPlaylist({ sources: [alarmTone], loop: 'all' })
  const [settingsVisible, setSettingsVisible] = useState(false)
  const [fallDetectionEnabled, setFallDetectionEnabled] = useState(false)
  const [timerEnabled, setTimerEnabled] = useState(false)
  const [timerMinutes, setTimerMinutes] = useState<SafetyTimerMinutes>(30)
  const [timerRemaining, setTimerRemaining] = useState(0)
  const [timerDeadline, setTimerDeadline] = useState<number | null>(null)
  const [spotterName, setSpotterName] = useState('')
  const [settingsLoaded, setSettingsLoaded] = useState(false)
  const [alertStartedAt, setAlertStartedAt] = useState<number | null>(null)
  const [alertTrigger, setAlertTrigger] = useState<SOSTriggerType | null>(null)
  const [sosSent, setSosSent] = useState(false)
  const [sosError, setSosError] = useState<string | null>(null)
  const [manualPromptVisible, setManualPromptVisible] = useState(false)
  const [callNotice, setCallNotice] = useState<string | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(CONFIRM_WINDOW_MS / 1000)
  const [holdProgress, setHoldProgress] = useState(0)
  const holdStartedAt = useRef<number | null>(null)
  const holdInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const alertInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  const alertStartedRef = useRef<number | null>(null)
  const firedRef = useRef(false)
  const lastImpactAt = useRef(0)
  const browserToneStop = useRef<(() => void) | null>(null)

  useEffect(() => {
    const key = `@jeevaraksha_sos_settings_${useGridStore.getState().localCode}`
    AsyncStorage.getItem(key)
      .then((stored) => {
        if (!stored) return
        const value: unknown = JSON.parse(stored)
        if (typeof value !== 'object' || value === null) return
        if ('fallDetectionEnabled' in value && typeof value.fallDetectionEnabled === 'boolean') {
          setFallDetectionEnabled(value.fallDetectionEnabled)
        }
        if (
          'timerMinutes' in value &&
          (value.timerMinutes === 1 ||
            value.timerMinutes === 15 ||
            value.timerMinutes === 30 ||
            value.timerMinutes === 45)
        ) {
          setTimerMinutes(value.timerMinutes)
        }
        if ('spotterName' in value && typeof value.spotterName === 'string') {
          setSpotterName(value.spotterName)
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to load SOS safety settings:', error)
      })
      .finally(() => {
        setSettingsLoaded(true)
      })
  }, [])

  useEffect(() => {
    if (!settingsLoaded) return
    const key = `@jeevaraksha_sos_settings_${useGridStore.getState().localCode}`
    AsyncStorage.setItem(
      key,
      JSON.stringify({ fallDetectionEnabled, timerMinutes, spotterName })
    ).catch((error: unknown) => {
      console.error('Unable to save SOS safety settings:', error)
    })
  }, [fallDetectionEnabled, settingsLoaded, spotterName, timerMinutes])

  const stopAlarm = useCallback(() => {
    if (alertInterval.current) clearInterval(alertInterval.current)
    alertInterval.current = null
    if (Platform.OS !== 'web') Vibration.cancel()
    browserToneStop.current?.()
    browserToneStop.current = null
    player.pause()
    player.seekTo(0)
    setAlertStartedAt(null)
    alertStartedRef.current = null
    setAlertTrigger(null)
    setSosSent(false)
    setSosError(null)
    setCallNotice(null)
    setRemainingSeconds(CONFIRM_WINDOW_MS / 1000)
    firedRef.current = false
  }, [player])

  const fireSos = useCallback(async (triggerType: SOSTriggerType) => {
    if (firedRef.current) return
    firedRef.current = true
    try {
      const location = await getSafeLiveLocation()
      const alertId = createSosAlert({
        linemanName: linemanName.trim() || 'Line Man',
        spotterName,
        feederId: feederId || 'Feeder 1',
        triggerType,
        ...location,
      })
      if (!alertId) {
        throw new Error('The SOS alert could not be saved for this station.')
      }
      setSosError(null)
      setSosSent(true)
    } catch (error) {
      firedRef.current = true
      const message =
        error instanceof Error ? error.message : 'Unable to send the SOS alert.'
      console.error('Unable to send the SOS alert:', error)
      setSosError(message)
    }
  }, [createSosAlert, feederId, linemanName, spotterName])

  const startAlarmTone = useCallback(() => {
    if (Platform.OS === 'web') {
      try {
        browserToneStop.current = startBrowserAlarmTone()
        if (!browserToneStop.current) player.play()
      } catch (error) {
        console.error('Unable to start the browser SOS alarm audio:', error)
        player.play()
      }
      return
    }

    setAudioModeAsync({ playsInSilentMode: true }).catch((error: unknown) => {
      console.error('Unable to configure the SOS alarm audio:', error)
    })
    player.play()
  }, [player])

  const startAlarm = useCallback((triggerType: SOSTriggerType, sendImmediately: boolean) => {
    if (alertStartedRef.current !== null) return
    const startedAt = Date.now()
    alertStartedRef.current = startedAt
    setAlertStartedAt(startedAt)
    setAlertTrigger(triggerType)
    setSosSent(false)
    setSosError(null)
    setCallNotice(null)
    setRemainingSeconds(CONFIRM_WINDOW_MS / 1000)
    firedRef.current = false
    if (Platform.OS !== 'web') Vibration.vibrate([0, 800, 250, 800], true)
    startAlarmTone()
    alertInterval.current = setInterval(() => {
      const elapsed = Date.now() - startedAt
      if (elapsed >= ALERT_WINDOW_MS) {
        stopAlarm()
        return
      }
      if (!sendImmediately && elapsed >= CONFIRM_WINDOW_MS && !firedRef.current) {
        void fireSos(triggerType)
      }
      if (!firedRef.current || !sendImmediately) {
        setRemainingSeconds(
          Math.max(0, Math.ceil((CONFIRM_WINDOW_MS - elapsed) / 1000))
        )
      }
    }, 250)
    if (sendImmediately) void fireSos(triggerType)
  }, [fireSos, startAlarmTone, stopAlarm])

  const startManualSos = useCallback(() => {
    if (firedRef.current) return
    setAlertTrigger('MANUAL_SOS')
    setSosSent(false)
    setSosError(null)
    setCallNotice(null)
    setManualPromptVisible(true)
    void fireSos('MANUAL_SOS')
  }, [fireSos])

  useEffect(() => {
    if (!timerEnabled || timerDeadline === null) return
    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((timerDeadline - Date.now()) / 1000)
      )
      setTimerRemaining(remaining)
      if (remaining === 0) {
        setTimerEnabled(false)
        setTimerDeadline(null)
        startAlarm('TIMER_OVERDUE', false)
      }
    }
    updateCountdown()
    const timer = setInterval(() => {
      updateCountdown()
    }, 250)
    return () => clearInterval(timer)
  }, [startAlarm, timerDeadline, timerEnabled])

  useEffect(() => {
    if (!fallDetectionEnabled || Platform.OS === 'web') return
    let cancelled = false
    let removeSubscription: (() => void) | null = null

    const subscribeToAccelerometer = async () => {
      try {
        const available = await Accelerometer.isAvailableAsync()
        if (cancelled) return
        if (!available) {
          console.warn('The accelerometer is unavailable on this device.')
          return
        }
        Accelerometer.setUpdateInterval(100)
        const subscription = Accelerometer.addListener(({ x, y, z }) => {
          const magnitude = Math.sqrt(x * x + y * y + z * z)
          const now = Date.now()
          if (magnitude > 2.6 && now - lastImpactAt.current > 5000) {
            lastImpactAt.current = now
            startAlarm('FALL_IMPACT', false)
          }
        })
        removeSubscription = () => subscription.remove()
      } catch (error) {
        if (!cancelled) {
          console.error('Unable to start the fall impact detector:', error)
        }
      }
    }

    void subscribeToAccelerometer()
    return () => {
      cancelled = true
      removeSubscription?.()
    }
  }, [fallDetectionEnabled, startAlarm])

  useEffect(
    () => () => {
      if (holdInterval.current) clearInterval(holdInterval.current)
      if (alertInterval.current) clearInterval(alertInterval.current)
      if (Platform.OS !== 'web') Vibration.cancel()
      browserToneStop.current?.()
      player.pause()
    },
    [player]
  )

  const beginHold = () => {
    if (holdStartedAt.current !== null) return
    holdStartedAt.current = Date.now()
    holdInterval.current = setInterval(() => {
      const elapsed = Date.now() - (holdStartedAt.current || Date.now())
      const progress = Math.min(elapsed / 2000, 1)
      setHoldProgress(progress)
      if (progress >= 1) {
        if (holdInterval.current) clearInterval(holdInterval.current)
        holdInterval.current = null
        holdStartedAt.current = null
        setHoldProgress(0)
        startManualSos()
      }
    }, 40)
  }

  const endHold = () => {
    if (holdInterval.current) clearInterval(holdInterval.current)
    holdInterval.current = null
    holdStartedAt.current = null
    setHoldProgress(0)
  }

  const handleSafe = () => {
    if (
      alertStartedRef.current === null ||
      Date.now() - alertStartedRef.current >= CONFIRM_WINDOW_MS
    ) return
    stopAlarm()
  }

  const callHelpline = async (number: '108' | '112') => {
    if (Platform.OS === 'web') {
      setCallNotice(
        `Demo: Call ${number} selected. The SOS location has been shared with the Power House.`
      )
      return
    }
    try {
      await Linking.openURL(`tel:${number}`)
    } catch (error) {
      console.error(`Unable to open the ${number} dialer:`, error)
    }
  }

  return (
    <>
      <View style={styles.headerActions}>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="Hold to trigger SOS"
          accessibilityHint="Hold for 2 seconds to send your location"
          onPressIn={beginHold}
          onPressOut={endHold}
          style={styles.headerSosButton}
          hoverColor={colors.crimson}
        >
          <View style={styles.headerProgressTrack}>
            <View
              style={[
                styles.headerProgressFill,
                { width: `${holdProgress * 100}%` },
              ]}
            />
          </View>
          <Text style={styles.headerSosText}>⚠ SOS</Text>
        </AnimatedPressable>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="SOS safety options"
          style={styles.menuButton}
          onPress={() => setSettingsVisible(true)}
          hoverColor={colors.crimson}
        >
          <Text style={styles.menuText}>⋮</Text>
        </AnimatedPressable>
      </View>

      <Modal
        visible={settingsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.backdrop}>
          <ScrollView contentContainerStyle={styles.modalScroll}>
            <View style={styles.settingsModal}>
              <View style={styles.headingRow}>
                <Text style={styles.modalTitle}>SOS Safety Options</Text>
                <AnimatedPressable
                  accessibilityLabel="Close safety options"
                  style={styles.closeButton}
                  onPress={() => setSettingsVisible(false)}
                >
                  <Text style={styles.closeText}>×</Text>
                </AnimatedPressable>
              </View>
              <View style={styles.optionCard}>
                <Text style={styles.optionTitle}>Spot Holder / Ground Helper</Text>
                <Text style={styles.optionStatus}>🔒 Always Active — Cannot be turned off</Text>
                <Text style={styles.label}>Ground Spotter Name (optional)</Text>
                <TextInput
                  accessibilityLabel="Ground Spotter Name"
                  value={spotterName}
                  onChangeText={setSpotterName}
                  placeholder="Enter ground spotter name"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  autoCapitalize="words"
                  maxLength={120}
                />
              </View>
              <View style={styles.optionCard}>
                <Text style={styles.optionTitle}>Automatic Fall & Impact Detector</Text>
                <Text style={styles.optionDescription}>
                  {Platform.OS === 'web'
                    ? 'Fall sensing requires a mobile device. Simulate Fall remains available for testing.'
                    : 'Uses accelerometer readings over 2.6G. Confirm within 1 minute to cancel escalation.'}
                </Text>
                <AnimatedPressable
                  disabled={Platform.OS === 'web'}
                  style={[
                    styles.toggleButton,
                    fallDetectionEnabled && styles.toggleEnabled,
                    Platform.OS === 'web' && styles.disabledButton,
                  ]}
                  onPress={() => setFallDetectionEnabled((enabled) => !enabled)}
                >
                  <Text style={styles.toggleText}>
                    {fallDetectionEnabled ? 'ON — Tap to turn off' : 'OFF — Tap to turn on'}
                  </Text>
                </AnimatedPressable>
                <AnimatedPressable
                  style={styles.demoButton}
                  onPress={() => {
                    setSettingsVisible(false)
                    startAlarm('FALL_IMPACT', false)
                  }}
                >
                  <Text style={styles.demoText}>Simulate Fall (Demo)</Text>
                </AnimatedPressable>
              </View>
              <View style={styles.optionCard}>
                <Text style={styles.optionTitle}>Safety Work Timer</Text>
                <Text style={styles.optionDescription}>
                  When time expires, an alarm starts and SOS escalates after 1 minute without a safety confirmation.
                </Text>
                <View style={styles.durationRow}>
                  {([1, 15, 30, 45] as const).map((minutes) => (
                    <AnimatedPressable
                      key={minutes}
                      selected={timerMinutes === minutes}
                      style={[styles.durationButton, timerMinutes === minutes && styles.durationSelected]}
                      onPress={() => setTimerMinutes(minutes)}
                    >
                      <Text style={styles.durationText}>{minutes} min</Text>
                    </AnimatedPressable>
                  ))}
                </View>
                <AnimatedPressable
                  style={[styles.toggleButton, timerEnabled && styles.toggleEnabled]}
                  onPress={() => {
                    const nextEnabled = !timerEnabled
                    setTimerEnabled(nextEnabled)
                    setTimerRemaining(nextEnabled ? timerMinutes * 60 : 0)
                    setTimerDeadline(
                      nextEnabled ? Date.now() + timerMinutes * 60 * 1000 : null
                    )
                  }}
                >
                  <Text style={styles.toggleText}>
                    {timerEnabled ? 'Timer running — Tap to stop' : 'Start safety timer'}
                  </Text>
                </AnimatedPressable>
                {timerEnabled && (
                  <Text style={styles.optionStatus}>
                    Remaining: {Math.floor(timerRemaining / 60)}:
                    {String(timerRemaining % 60).padStart(2, '0')}
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={alertStartedAt !== null}
        animationType="fade"
        onRequestClose={() => {
          if (
            alertStartedRef.current !== null &&
            Date.now() - alertStartedRef.current < CONFIRM_WINDOW_MS
          ) handleSafe()
        }}
      >
        <View style={styles.alertScreen}>
          <Text style={styles.alertTitle}>
            {sosSent ? 'SOS SENT TO POWER HOUSE' : 'SAFETY CHECK REQUIRED'}
          </Text>
          <Text style={styles.alertDescription}>
            {sosSent
          ? 'The Power House has been notified. Open the dialer to call 108 if emergency assistance is needed.'
              : `Possible ${alertTrigger === 'FALL_IMPACT' ? 'fall or impact' : 'work timer expiry'} detected.`}
          </Text>
          {!sosSent && (
            <Text style={styles.countdown}>
              {remainingSeconds > 0
                ? `SOS escalation in ${remainingSeconds}s`
                : 'Sending SOS...'}
            </Text>
          )}
          {sosSent && (
            <View style={styles.callActions}>
              <AnimatedPressable
                style={styles.callButton}
                onPress={() => void callHelpline('108')}
              >
                <Text style={styles.callText}>Call 108</Text>
              </AnimatedPressable>
            </View>
          )}
          {!!sosError && <Text style={styles.callNotice}>{sosError}</Text>}
          {!!callNotice && <Text style={styles.callNotice}>{callNotice}</Text>}
          {!!sosError && alertTrigger && (
            <AnimatedPressable
              style={styles.callButton}
              onPress={() => {
                firedRef.current = false
                setSosError(null)
                void fireSos(alertTrigger)
              }}
            >
              <Text style={styles.callText}>Retry SOS</Text>
            </AnimatedPressable>
          )}
          {!sosSent && remainingSeconds > 0 && (
            <AnimatedPressable style={styles.safeButton} onPress={handleSafe}>
              <Text style={styles.safeText}>STOP ALERT (I&apos;m SAFE)</Text>
            </AnimatedPressable>
          )}
          <Text style={styles.alertFootnote}>
            Tap Call 108 to open the phone dialer and confirm the call.
          </Text>
        </View>
      </Modal>

      <Modal
        visible={manualPromptVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (sosSent || sosError) {
            setManualPromptVisible(false)
            setCallNotice(null)
            firedRef.current = false
          }
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.manualModal}>
            <Text style={styles.modalTitle}>Emergency SOS</Text>
            <Text style={styles.alertDescription}>
              {sosSent
                ? 'Live location has been shared with the Power House. Choose an emergency number to open the dialer.'
                : sosError || 'Sending SOS and live location to the Power House...'}
            </Text>
            {sosSent && (
              <View style={styles.manualCallButtons}>
                <AnimatedPressable
                  style={styles.callButton}
                  onPress={() => void callHelpline('108')}
                >
                  <Text style={styles.callText}>Call 108 (Ambulance)</Text>
                </AnimatedPressable>
                <AnimatedPressable
                  style={styles.callButton}
                  onPress={() => void callHelpline('112')}
                >
                  <Text style={styles.callText}>Call 112 (National Emergency)</Text>
                </AnimatedPressable>
              </View>
            )}
            {sosError && (
              <AnimatedPressable
                style={styles.callButton}
                onPress={() => {
                  firedRef.current = false
                  setSosError(null)
                  void fireSos('MANUAL_SOS')
                }}
              >
                <Text style={styles.callText}>Retry SOS</Text>
              </AnimatedPressable>
            )}
            {!!callNotice && <Text style={styles.callNotice}>{callNotice}</Text>}
            {(sosSent || sosError) && (
              <AnimatedPressable
                style={styles.safeButton}
                onPress={() => {
                  setManualPromptVisible(false)
                  setCallNotice(null)
                  firedRef.current = false
                }}
              >
                <Text style={styles.safeText}>Close</Text>
              </AnimatedPressable>
            )}
            <Text style={styles.alertFootnote}>
              Emergency calls open your phone dialer and require confirmation.
            </Text>
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerSosButton: {
    ...headerActionSurface,
    overflow: 'hidden',
    shadowColor: '#EF4444',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 7,
  },
  headerProgressTrack: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'transparent',
  },
  headerProgressFill: { height: '100%', backgroundColor: '#FCA5A5' },
  headerSosText: {
    zIndex: 1,
    color: '#B91C1C',
    fontSize: 14,
    fontWeight: '900',
  },
  menuButton: {
    ...headerActionSurface,
    width: 44,
    paddingHorizontal: 0,
  },
  menuText: { color: colors.heading, fontSize: 28, fontWeight: '800', lineHeight: 30 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.65)', justifyContent: 'center' },
  modalScroll: { padding: 18, flexGrow: 1, justifyContent: 'center' },
  settingsModal: { backgroundColor: '#E6EBF1', borderRadius: 20, padding: 18, ...raisedShadow },
  modalTitle: { flex: 1, color: colors.heading, fontSize: 21, fontWeight: '800' },
  closeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: colors.heading, fontSize: 30, lineHeight: 34 },
  optionCard: { backgroundColor: '#E6EBF1', borderRadius: 16, padding: 14, marginTop: 14, ...insetSurface },
  optionTitle: { color: colors.heading, fontSize: 16, fontWeight: '800' },
  optionStatus: { color: '#047857', fontSize: 13, fontWeight: '700', marginTop: 7 },
  optionDescription: { color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 6 },
  label: { color: colors.text, fontSize: 13, marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: '#E6EBF1', padding: 12, borderRadius: 12, color: colors.heading, ...insetSurface },
  toggleButton: { marginTop: 12, padding: 12, borderRadius: 12, alignItems: 'center', backgroundColor: '#CBD5E1' },
  toggleEnabled: { backgroundColor: '#A7F3D0' },
  toggleText: { color: colors.heading, fontWeight: '800' },
  disabledButton: { opacity: 0.55 },
  demoButton: { marginTop: 10, padding: 12, borderRadius: 12, alignItems: 'center', backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#EF4444' },
  demoText: { color: '#B91C1C', fontWeight: '800' },
  durationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  durationButton: { flexGrow: 1, padding: 10, alignItems: 'center', borderRadius: 12, backgroundColor: '#E6EBF1', ...raisedShadow },
  durationSelected: { backgroundColor: '#FDE68A', borderWidth: 1, borderColor: '#F59E0B' },
  durationText: { color: colors.heading, fontWeight: '700' },
  alertScreen: { flex: 1, backgroundColor: '#7F1D1D', alignItems: 'center', justifyContent: 'center', padding: 24 },
  alertTitle: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', textAlign: 'center' },
  alertDescription: { color: '#FEE2E2', fontSize: 18, textAlign: 'center', marginTop: 16 },
  countdown: { color: '#FCA5A5', fontSize: 24, fontWeight: '800', marginTop: 22, textAlign: 'center' },
  callActions: { flexDirection: 'row', gap: 12, marginTop: 28 },
  callButton: { paddingVertical: 14, paddingHorizontal: 22, backgroundColor: '#FDE68A', borderRadius: 14 },
  callText: { color: '#111827', fontSize: 17, fontWeight: '900' },
  callNotice: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', textAlign: 'center', marginTop: 14 },
  safeButton: { width: '100%', marginTop: 30, paddingVertical: 22, borderRadius: 18, alignItems: 'center', backgroundColor: '#FFFFFF' },
  safeText: { color: '#991B1B', fontSize: 20, textAlign: 'center', fontWeight: '900' },
  alertFootnote: { color: '#FEE2E2', textAlign: 'center', fontSize: 12, marginTop: 14 },
  manualModal: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: '#7F1D1D', borderRadius: 20, padding: 22, alignItems: 'center' },
  manualCallButtons: { width: '100%', gap: 10, marginTop: 20 },
})
