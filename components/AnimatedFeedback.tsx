import React, { useEffect, useState } from 'react'
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { colors, hoverGlow, pressedSurface } from './SoftTheme'

interface AnimatedPressableProps
  extends Omit<
    PressableProps,
    'style' | 'onPressIn' | 'onPressOut' | 'children'
  > {
  style?: StyleProp<ViewStyle>
  containerStyle?: StyleProp<ViewStyle>
  selected?: boolean
  hoverColor?: string
  children?: React.ReactNode
  onPressIn?: PressableProps['onPressIn']
  onPressOut?: PressableProps['onPressOut']
}

export function AnimatedPressable({
  style,
  containerStyle,
  selected = false,
  hoverColor = colors.amber,
  onPressIn,
  onPressOut,
  children,
  ...pressableProps
}: AnimatedPressableProps) {
  const [scale] = useState(() => new Animated.Value(selected ? 1.02 : 1))
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)

  useEffect(() => {
    Animated.spring(scale, {
      toValue: selected ? 1.02 : 1,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }, [scale, selected])

  const handlePressIn: NonNullable<PressableProps['onPressIn']> = (event) => {
    setPressed(true)
    Animated.spring(scale, {
      toValue: 0.985,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
    onPressIn?.(event)
  }

  const handlePressOut: NonNullable<PressableProps['onPressOut']> = (event) => {
    setPressed(false)
    Animated.spring(scale, {
      toValue: selected ? 1.02 : hovered ? 1.015 : 1,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
    onPressOut?.(event)
  }

  const handleHoverIn = () => {
    setHovered(true)
    Animated.spring(scale, {
      toValue: 1.015,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }

  const handleHoverOut = () => {
    setHovered(false)
    Animated.spring(scale, {
      toValue: selected ? 1.02 : pressed ? 0.985 : 1,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: Platform.OS !== 'web',
    }).start()
  }

  return (
    <Pressable
      {...pressableProps}
      style={containerStyle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onHoverIn={Platform.OS === 'web' ? handleHoverIn : undefined}
      onHoverOut={Platform.OS === 'web' ? handleHoverOut : undefined}
    >
      <Animated.View
        style={[
          style,
          hovered && !pressed && hoverGlow(hoverColor),
          pressed && pressedSurface,
          {
            overflow: 'visible',
            transform: [
              { translateY: hovered && !pressed ? -1 : 0 },
              { scale },
            ],
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  )
}

export function AnimatedEntrance({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode
  delay?: number
  style?: StyleProp<ViewStyle>
}) {
  const [opacity] = useState(() => new Animated.Value(0))
  const [translateY] = useState(() => new Animated.Value(14))

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        delay,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        delay,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ])
    animation.start()
    return () => animation.stop()
  }, [delay, opacity, translateY])

  return (
    <Animated.View
      style={[style, { opacity, transform: [{ translateY }] }]}
    >
      {children}
    </Animated.View>
  )
}
