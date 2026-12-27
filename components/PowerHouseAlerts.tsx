import React, { useEffect, useRef, useState } from 'react'
import {
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { setAudioModeAsync, useAudioPlaylist } from 'expo-audio'
import { AnimatedPressable } from './AnimatedFeedback'
import { colors, headerActionSurface, raisedShadow } from './SoftTheme'
import { useGridStore } from '../store/useGridStore'
import type { SOSAlert } from '../types/sos'
import { startBrowserAlarmTone } from '../utils/browserAlarm'

const alarmTone = require('../assets/sos-tone.wav')
const ALARM_DURATION_MS = 5 * 60 * 1000

const getTriggerLabel = (triggerType: SOSAlert['triggerType']) => {
  if (triggerType === 'FALL_IMPACT') return 'Fall Impact Detected'
  if (triggerType === 'TIMER_OVERDUE') return 'Work Timer Overdue'
  return 'Manual/Spotter SOS'
}

export default function PowerHouseAlerts() {
  const alerts = useGridStore((state) => state.sosAlerts)
  const activeAlertsCount = useGridStore((state) => state.activeAlertsCount)
  const acknowledgeSosAlert = useGridStore((state) => state.acknowledgeSosAlert)
  const [alertsVisible, setAlertsVisible] = useState(false)
  const [popupAlert, setPopupAlert] = useState<SOSAlert | null>(null)
  const [soundingAlertId, setSoundingAlertId] = useState<string | null>(null)
  const [callNotice, setCallNotice] = useState<{
    alertId: string
    message: string
  } | null>(null)
  const knownIds = useRef(new Set<string>())
  const player = useAudioPlaylist({ sources: [alarmTone], loop: 'all' })
  const browserToneStop = useRef<(() => void) | null>(null)
  const soundingAlertIsActive = alerts.some(
    (alert) => alert.id === soundingAlertId && alert.status === 'ACTIVE'
  )

  useEffect(() => {
    const latestActive = alerts.find(
      (alert) => alert.status === 'ACTIVE' && !knownIds.current.has(alert.id)
    )
    for (const alert of alerts) knownIds.current.add(alert.id)
    if (!latestActive) return
    setPopupAlert(latestActive)
    setSoundingAlertId(latestActive.id)
  }, [alerts])

  useEffect(() => {
    if (!soundingAlertId) return
    browserToneStop.current?.()
    browserToneStop.current = null
    if (!soundingAlertIsActive) {
      player.pause()
      player.seekTo(0)
      return
    }
    if (Platform.OS === 'web') {
      try {
        browserToneStop.current = startBrowserAlarmTone()
        if (!browserToneStop.current) player.play()
      } catch (error) {
        console.error('Unable to start the browser emergency alert audio:', error)
        player.play()
      }
    } else {
      setAudioModeAsync({ playsInSilentMode: true }).catch((error: unknown) => {
        console.error('Unable to configure the emergency alert audio:', error)
      })
      player.play()
    }
    const timeout = setTimeout(() => {
      browserToneStop.current?.()
      browserToneStop.current = null
      player.pause()
      player.seekTo(0)
      setSoundingAlertId(null)
    }, ALARM_DURATION_MS)
    return () => clearTimeout(timeout)
  }, [player, soundingAlertId, soundingAlertIsActive])

  useEffect(
    () => () => {
      browserToneStop.current?.()
      player.pause()
    },
    [player]
  )

  const acknowledge = (alertId: string) => {
    acknowledgeSosAlert(alertId)
    setPopupAlert((current) => (current?.id === alertId ? null : current))
    if (soundingAlertId === alertId) {
      browserToneStop.current?.()
      browserToneStop.current = null
      player.pause()
      player.seekTo(0)
      setSoundingAlertId(null)
    }
  }

  const openMap = async (alert: SOSAlert) => {
    if (alert.latitude === undefined || alert.longitude === undefined) return
    try {
      await Linking.openURL(
        `https://maps.google.com/?q=${alert.latitude},${alert.longitude}`
      )
    } catch (error) {
      console.error('Unable to open the emergency alert location:', error)
    }
  }

  const callEmergencyNumber = async (
    alert: SOSAlert,
    number: '108' | '112'
  ) => {
    if (Platform.OS === 'web') {
      setCallNotice({
        alertId: alert.id,
        message: `Demo: Call ${number} selected. No call was placed from this device.`,
      })
      return
    }
    try {
      await Linking.openURL(`tel:${number}`)
      setCallNotice(null)
    } catch (error) {
      console.error(`Unable to open the ${number} emergency dialer:`, error)
      setCallNotice({
        alertId: alert.id,
        message: `Unable to open the phone dialer for ${number}.`,
      })
    }
  }

  const renderAlert = (alert: SOSAlert, isPopup = false) => (
    <View
      key={alert.id}
      style={[styles.alertCard, isPopup && styles.popupCard]}
    >
      <Text style={styles.alertName}>{alert.linemanName}</Text>
      <Text style={styles.alertLine}>Spotter: {alert.spotterName || 'Not provided'}</Text>
      <Text style={styles.alertLine}>Feeder ID: {alert.feederId}</Text>
      <Text style={styles.alertLine}>Reason: {getTriggerLabel(alert.triggerType)}</Text>
      <Text style={styles.alertLine}>
        Time: {new Date(alert.createdAt).toLocaleString()}
      </Text>
      <Text style={styles.alertLine}>
        GPS:{' '}
        {alert.latitude !== undefined && alert.longitude !== undefined
          ? `${alert.latitude.toFixed(6)}, ${alert.longitude.toFixed(6)}`
          : 'Unavailable'}
      </Text>
      <View style={styles.callButtons}>
        <AnimatedPressable
          accessibilityRole="button"
          style={styles.callButton}
          onPress={() => void callEmergencyNumber(alert, '108')}
          hoverColor={colors.crimson}
        >
          <Text style={styles.callButtonText}>Call 108 (Ambulance)</Text>
        </AnimatedPressable>
        <AnimatedPressable
          accessibilityRole="button"
          style={styles.callButton}
          onPress={() => void callEmergencyNumber(alert, '112')}
          hoverColor={colors.crimson}
        >
          <Text style={styles.callButtonText}>Call 112 (Emergency)</Text>
        </AnimatedPressable>
      </View>
      {callNotice?.alertId === alert.id && (
        <Text accessibilityRole="alert" style={styles.callNotice}>
          {callNotice.message}
        </Text>
      )}
      <Text style={[styles.status, alert.status === 'ACTIVE' && styles.activeStatus]}>
        {alert.status === 'ACTIVE' ? 'ACTIVE — RESCUE NOT ACKNOWLEDGED' : 'ACKNOWLEDGED'}
      </Text>
      {alert.status === 'ACKNOWLEDGED' && alert.acknowledgedAt && (
        <Text style={styles.alertLine}>
          Acknowledged: {new Date(alert.acknowledgedAt).toLocaleString()}
        </Text>
      )}
      {alert.latitude !== undefined && alert.longitude !== undefined && (
        <AnimatedPressable
          style={styles.mapButton}
          onPress={() => void openMap(alert)}
          hoverColor={colors.amber}
        >
          <Text style={styles.mapText}>Open in Google Maps</Text>
        </AnimatedPressable>
      )}
      {alert.status === 'ACTIVE' && (
        <AnimatedPressable
          style={styles.ackButton}
          onPress={() => acknowledge(alert.id)}
          hoverColor={colors.emerald}
        >
          <Text style={styles.ackText}>Acknowledge Rescue</Text>
        </AnimatedPressable>
      )}
    </View>
  )

  return (
    <>
      <View>
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel={`Emergency alerts, ${activeAlertsCount} active`}
          style={styles.tabButton}
          onPress={() => setAlertsVisible(true)}
          hoverColor={colors.crimson}
        >
          <Text style={styles.tabText}>⚠ Alert</Text>
          {activeAlertsCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{activeAlertsCount}</Text>
            </View>
          )}
        </AnimatedPressable>
      </View>

      <Modal
        visible={alertsVisible}
        animationType="slide"
        onRequestClose={() => setAlertsVisible(false)}
      >
        <View style={styles.listScreen}>
          <View style={styles.header}>
            <Text style={styles.title}>Emergency Alerts</Text>
            <AnimatedPressable
              accessibilityLabel="Close emergency alerts"
              style={styles.closeButton}
              onPress={() => setAlertsVisible(false)}
            >
              <Text style={styles.closeText}>×</Text>
            </AnimatedPressable>
          </View>
          <ScrollView contentContainerStyle={styles.listContent}>
            {alerts.length === 0 ? (
              <Text style={styles.emptyText}>No SOS alerts for this station.</Text>
            ) : (
              alerts.map((alert) => renderAlert(alert))
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={popupAlert !== null}
        animationType="fade"
        onRequestClose={() => setPopupAlert(null)}
      >
        <View style={styles.popupScreen}>
          <View style={styles.popupHeader}>
            <Text style={styles.popupTitle}>EMERGENCY SOS ALERT</Text>
            <AnimatedPressable
              accessibilityLabel="Close SOS popup without acknowledging"
              style={styles.closeButton}
              onPress={() => setPopupAlert(null)}
            >
              <Text style={styles.closeText}>×</Text>
            </AnimatedPressable>
          </View>
          <Text style={styles.popupNotice}>
            Closing this pop-up does not acknowledge or clear the saved alert.
          </Text>
          <ScrollView contentContainerStyle={styles.popupContent}>
            {popupAlert && renderAlert(popupAlert, true)}
          </ScrollView>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  tabButton: headerActionSurface,
  tabText: { color: '#B91C1C', fontSize: 14, fontWeight: '900' },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    marginLeft: 6,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  listScreen: { flex: 1, backgroundColor: '#E6EBF1', paddingTop: 54 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: colors.heading, fontSize: 24, fontWeight: '900', flex: 1 },
  closeButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  closeText: { color: colors.heading, fontSize: 32, lineHeight: 36 },
  listContent: { padding: 18, paddingBottom: 48 },
  emptyText: { color: colors.muted, textAlign: 'center', padding: 28 },
  alertCard: {
    backgroundColor: '#E6EBF1',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    ...raisedShadow,
  },
  popupCard: { backgroundColor: '#FFFFFF', borderColor: '#FCA5A5', borderWidth: 2 },
  alertName: { color: '#991B1B', fontSize: 22, fontWeight: '900' },
  alertLine: { color: colors.heading, fontSize: 15, marginTop: 8 },
  status: { color: colors.muted, fontSize: 13, fontWeight: '800', marginTop: 12 },
  activeStatus: { color: '#B91C1C' },
  mapButton: { backgroundColor: '#DBEAFE', padding: 13, borderRadius: 12, alignItems: 'center', marginTop: 14 },
  mapText: { color: '#1D4ED8', fontSize: 15, fontWeight: '800' },
  ackButton: { backgroundColor: '#047857', padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  ackText: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  callButtons: { gap: 8, marginTop: 14 },
  callButton: {
    backgroundColor: '#B91C1C',
    padding: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  callButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  callNotice: {
    color: '#7F1D1D',
    backgroundColor: '#FEE2E2',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
  },
  popupScreen: { flex: 1, backgroundColor: '#7F1D1D', paddingTop: 48 },
  popupHeader: {
    paddingHorizontal: 20,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  popupTitle: { color: '#FFFFFF', flex: 1, fontSize: 25, fontWeight: '900' },
  popupNotice: { color: '#FEE2E2', fontSize: 14, paddingHorizontal: 20, marginVertical: 10 },
  popupContent: { padding: 18, paddingBottom: 48 },
})
