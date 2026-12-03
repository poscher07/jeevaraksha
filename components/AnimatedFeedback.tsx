import React, { useEffect, useState } from 'react'
import {
  Animated,
  Easing,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native'

interface AnimatedPressableProps
  extends Omit<
    PressableProps,
    'style' | 'onPressIn' | 'onPressOut' | 'children'
  > {
  style?: StyleProp<ViewStyle>
  containerStyle?: StyleProp<ViewStyle>
  selected?: boolean
  children?: React.ReactNode
  onPressIn?: PressableProps['onPressIn']
  onPressOut?: PressableProps['onPressOut']
}

export function AnimatedPressable({
  style,
  containerStyle,
  selected = false,
  onPressIn,
  onPressOut,
  children,
  ...pressableProps
}: AnimatedPressableProps) {
  const [scale] = useState(() => new Animated.Value(selected ? 1.02 : 1))

  useEffect(() => {
    Animated.spring(scale, {
      toValue: selected ? 1.02 : 1,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: true,
    }).start()
  }, [scale, selected])

  const handlePressIn: NonNullable<PressableProps['onPressIn']> = (event) => {
    Animated.spring(scale, {
      toValue: 0.96,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: true,
    }).start()
    onPressIn?.(event)
  }

  const handlePressOut: NonNullable<PressableProps['onPressOut']> = (event) => {
    Animated.spring(scale, {
      toValue: selected ? 1.02 : 1,
      damping: 18,
      stiffness: 240,
      mass: 0.8,
      useNativeDriver: true,
    }).start()
    onPressOut?.(event)
  }

  return (
    <Pressable
      {...pressableProps}
      style={containerStyle}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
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
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        delay,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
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
