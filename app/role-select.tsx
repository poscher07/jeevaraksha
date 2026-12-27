import React, { useCallback, useState } from 'react'
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  ScrollView,
  Alert,
} from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useGridStore } from '../store/useGridStore'
import { AnimatedEntrance, AnimatedPressable } from '../components/AnimatedFeedback'
import { colors, insetSurface, raisedShadow } from '../components/SoftTheme'

export default function RoleSelectScreen() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [selectedRole, setSelectedRole] = useState<'line-man' | 'power-house' | null>(null)
  const {
    localCode,
    setLocalCode,
    setName: storeSetName,
    setRole,
    joinStation,
    persistLoginSession,
    clearActiveSession,
    validateLocalCode,
  } = useGridStore()

  useFocusEffect(
    useCallback(() => {
      setSelectedRole(null)
      setName('')
      clearActiveSession()
    }, [clearActiveSession])
  )

  const handleNameChange = (text: string) => {
    setName(text)
    storeSetName(text)
  }

  const handleRolePress = (role: 'line-man' | 'power-house') => {
    setSelectedRole(role)
    setRole(role)
  }
  const canContinue =
    !!selectedRole && !!name.trim() && validateLocalCode(localCode)

  const handleLoginPress = async () => {
    if (!name.trim()) {
      Alert.alert('Name required', 'Please enter your name.')
      return
    }
    if (!validateLocalCode(localCode)) {
      Alert.alert('Invalid local code', 'Enter a local code using digits only.')
      return
    }
    if (!selectedRole) {
      Alert.alert('Role required', 'Please select your role.')
      return
    }
    if (!joinStation()) {
      Alert.alert('Unable to join station', 'Check the local code and try again.')
      return
    }
    try {
      await persistLoginSession()
    } catch (error) {
      Alert.alert(
        'Login session not saved',
        error instanceof Error
          ? error.message
          : 'Unable to save this login on the device.'
      )
      return
    }

    if (selectedRole === 'line-man') {
      router.push('/lineman-dashboard')
    } else {
      router.push('/powerhouse-dashboard')
    }
  }

  return (
    <View style={styles.backgroundOverlay}>
        <ScrollView contentContainerStyle={styles.container}>
          <AnimatedEntrance>
          <Text style={styles.title}>JeevaRaksha Login</Text>
          <Text style={styles.subtitle}>Please fill in your details</Text>
          </AnimatedEntrance>
          
          {/* Role Selector */}
          <AnimatedEntrance delay={80}>
          <View style={styles.roleCard}>
              <Text style={styles.roleLabel}>Role:</Text>
              <View style={styles.roleOptions}>
                <AnimatedPressable
                  containerStyle={styles.roleOptionContainer}
                  style={[
                    styles.roleOption,
                    selectedRole === 'line-man' && styles.roleOptionSelected,
                  ]}
                  onPress={() => handleRolePress('line-man')}
                  selected={selectedRole === 'line-man'}
                  hoverColor={colors.amber}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: selectedRole === 'line-man' }}
                >
                  <Text
                    style={[
                      styles.roleText,
                      selectedRole === 'line-man' && styles.roleTextSelected,
                    ]}
                  >
                    Line Man
                  </Text>
                  {selectedRole === 'line-man' && (
                    <Text style={styles.selectedBadge}>SELECTED</Text>
                  )}
                </AnimatedPressable>
                <AnimatedPressable
                  containerStyle={styles.roleOptionContainer}
                  style={[
                    styles.roleOption,
                    selectedRole === 'power-house' && styles.roleOptionSelected,
                  ]}
                  onPress={() => handleRolePress('power-house')}
                  selected={selectedRole === 'power-house'}
                  hoverColor={colors.amber}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: selectedRole === 'power-house' }}
                >
                  <Text
                    style={[
                      styles.roleText,
                      selectedRole === 'power-house' && styles.roleTextSelected,
                    ]}
                  >
                    Power House Holder
                  </Text>
                  {selectedRole === 'power-house' && (
                    <Text style={styles.selectedBadge}>SELECTED</Text>
                  )}
                </AnimatedPressable>
              </View>
          </View>
          </AnimatedEntrance>

          {/* Name Input - Mandatory */}
          <AnimatedEntrance delay={150}>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Full Name</Text>
            <TextInput
              placeholder="e.g., Ramesh"
              value={name}
              onChangeText={handleNameChange}
              style={styles.input}
              autoCapitalize="words"
              returnKeyType="next"
            />
          </View>
          </AnimatedEntrance>

          {/* Common Local Code Input - Numbers Only */}
          <AnimatedEntrance delay={220}>
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Local Code</Text>
            <TextInput
              placeholder="e.g., 577201"
              keyboardType="number-pad"
              value={localCode}
              onChangeText={setLocalCode}
              style={styles.input}
              autoCapitalize="none"
              returnKeyType="done"
            />
          </View>
          </AnimatedEntrance>

          <AnimatedEntrance delay={290}>
          <AnimatedPressable
            style={[
              styles.loginButton,
              canContinue && styles.loginButtonReady,
            ]}
            onPress={handleLoginPress}
            hoverColor={colors.amber}
          >
            <Text style={styles.buttonText}>Continue</Text>
          </AnimatedPressable>
          </AnimatedEntrance>
        </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  backgroundOverlay: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  container: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 112,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.heading,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: colors.text,
    textAlign: 'center',
    marginBottom: 24,
  },
  roleCard: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 16,
    marginBottom: 20,
    ...raisedShadow,
  },
  roleLabel: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
  roleOptions: {
    flexDirection: 'row',
    gap: 12,
  },
  roleOption: {
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    ...raisedShadow,
  },
  roleOptionContainer: { flex: 1 },
  roleOptionSelected: {
    backgroundColor: '#F59E0B',
    borderColor: '#FDE68A',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 14,
    elevation: 9,
  },
  roleText: {
    color: colors.heading,
    fontSize: 14,
    textAlign: 'center',
  },
  roleTextSelected: { fontWeight: '700' },
  selectedBadge: {
    color: colors.heading,
    fontSize: 9,
    fontWeight: '800',
    marginTop: 6,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 16,
    color: colors.heading,
    fontSize: 16,
    ...insetSurface,
  },
  loginButton: {
    backgroundColor: '#F59E0B',
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  loginButtonReady: {
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 16,
    elevation: 10,
  },
  buttonText: {
    color: colors.heading,
    fontSize: 18,
    fontWeight: '600',
  },
})