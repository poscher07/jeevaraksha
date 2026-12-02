import React, { useState } from 'react'
import {
  ImageBackground,
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardTypeOptions,
  Pressable,
  Animated,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useStore } from '../store/useGridStore'
import { LucideIcon } from 'lucide-react-native'

export default function RoleSelectScreen() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [selectedRole, setSelectedRole] = useState<'line-man' | 'power-house' | null>(null)
  const { setLocalCode, setName: storeSetName } = useGridStore()

  // Sync name to store when it changes
  const handleNameChange = (text: string) => {
    setName(text)
    storeSetName(text)
  }

  const handleRolePress = (role: 'line-man' | 'power-house') => {
    setSelectedRole(role)
  }

  const handleLoginPress = () => {
    // Validate that name is provided
    if (!name.trim()) {
      alert('Name is mandatory')
      return
    }
    // Validate local code is numeric and provided
    const { localCode } = useGridStore()
    if (!useGridStore().validateLocalCode(localCode)) {
      alert('Local code must be numeric only (0-9)')
      return
    }
    // Navigate to appropriate dashboard
    if (selectedRole === 'line-man') {
      router.push('/lineman-dashboard')
    } else if (selectedRole === 'power-house') {
      router.push('/powerhouse-dashboard')
    }
  }

  return (
    <ImageBackground
      source={{
        uri: 'https://images.unsplash.com/photo-1559591442-5d7a09ab2f1b?w=1600&h=900&fit=crop',
      }}
      style={StyleSheet.absoluteFill}
    >
      <View style={styles.backgroundOverlay}>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={styles.title}>JeevaRaksha Login</Text>
          <Text style={styles.subtitle}>Please fill in your details</Text>
          
          {/* Role Selector */}
          {selectedRole && (
            <View style={styles.roleCard}>
              <Text style={styles.roleLabel}>Role:</Text>
              <View style={styles.roleOptions}>
                <Pressable
                  style={[
                    styles.roleOption,
                    selectedRole === 'line-man' && styles.roleOptionSelected,
                  ]}
                  onPress={() => handleRolePress('line-man')
                  }
                >
                  <Text style={styles.roleText}>Line Man</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.roleOption,
                    selectedRole === 'power-house' && styles.roleOptionSelected,
                  ]}
                  onPress={() => handleRolePress('power-house')
                  }
                >
                  <Text style={styles.roleText}>Power House Holder</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Name Input - Mandatory */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Full Name</Text>
            <TextInput
              placeholder="e.g., Ramesh"
              value={name}
              onChangeText={handleNameChange}
              style={styles.input}
              autoCapitalize="Words"
              returnKeyType="next"
            />
          </View>

          {/* Common Local Code Input - Numbers Only */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Local Code</Text>
            <TextInput
              placeholder="e.g., 577201"
              keyboardType="number-pad"
              value={useGridStore().localCode}
              onChangeText={useGridStore().setLocalCode}
              style={styles.input}
              autoCapitalize="off"
              returnKeyType="done"
            />
          </View>

          <TouchableOpacity style={styles.loginButton} onPress={handleLoginPress}>
            <Text style={styles.buttonText}>Continue</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </ImageBackground>
  )
}

const styles = StyleSheet.create({
  backgroundOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
  },
  container: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#F59E0B',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#CCCCCC',
    textAlign: 'center',
    marginBottom: 24,
  },
  roleCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    padding: 16,
    borderRadius: 8,
    marginBottom: 20,
  },
  roleLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    marginBottom: 8,
  },
  roleOptions: {
    flexDirection: 'row',
    gap: 12,
  },
  roleOption: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 12,
    borderRadius: 6,
  },
  roleOptionSelected: {
    backgroundColor: '#F59E0B',
  },
  roleText: {
    color: '#111827',
    fontSize: 14,
    textAlign: 'center',
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    marginBottom: 6,
    display: 'block',
  },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 12,
    borderRadius: 6,
    color: '#FFFFFF',
    fontSize: 16,
  },
  loginButton: {
    backgroundColor: '#F59E0B',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonText: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '600',
  },
})