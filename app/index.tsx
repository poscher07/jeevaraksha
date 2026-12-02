import React from 'react'
import { ImageBackground, StyleSheet, View, TouchableOpacity, Text, Dimensions } from 'react-native'
import { useRouter } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window')

export default function WelcomeScreen() {
  const router = useRouter()

  const handleLoginPress = () => {
    router.push('/role-select')
  }

  return (
    <ImageBackground
      source={{
        uri: 'https://images.unsplash.com/photo-1558655109-60f12d8e62f6?w=1600&h=900&fit=crop',
      }}
      style={StyleSheet.absoluteFill}
    >
      <View style={styles.overlay}>
        <LinearGradient
          colors={['rgba(15, 23, 42, 0.8)', 'rgba(15, 23, 42, 0.)']}
          start={0}
          end={1}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.content}>
          <Text style={styles.branding}>JEEVARAKSHA</Text>
          <Text style={styles.subtitle}>Line & Substation Safety Handshake</Text>
          <TouchableOpacity style={styles.loginButton} onPress={handleLoginPress}>
            <Text style={styles.loginButtonText}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  content: {
    padding: 30,
    alignItems: 'center',
    width: SCREEN_WIDTH * 0.85,
  },
  branding: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#F59E0B',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 30,
  },
  loginButton: {
    backgroundColor: '#F59E0B',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 0,
  },
  loginButtonText: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '600',
  },
})