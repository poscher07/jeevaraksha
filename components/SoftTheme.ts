import { Platform, type ViewStyle } from 'react-native'

type RaisedShadowStyle = Pick<
  ViewStyle,
  | 'boxShadow'
  | 'borderWidth'
  | 'borderColor'
  | 'shadowColor'
  | 'shadowOffset'
  | 'shadowOpacity'
  | 'shadowRadius'
  | 'elevation'
>

export const colors = {
  surface: '#E6EBF1',
  heading: '#1E293B',
  text: '#475569',
  muted: '#64748B',
  amber: '#D97706',
  gold: '#F59E0B',
  emerald: '#10B981',
  crimson: '#EF4444',
}

export const raisedShadow: RaisedShadowStyle =
  Platform.OS === 'web'
    ? {
        boxShadow: '7px 7px 15px #C5CDD8, -7px -7px 15px #FFFFFF',
      }
    : {
        borderWidth: 1,
        borderColor: '#FFFFFF',
        shadowColor: '#C5CDD8',
        shadowOffset: { width: 5, height: 5 },
        shadowOpacity: 0.55,
        shadowRadius: 10,
        elevation: 4,
      }

export const headerActionSurface: ViewStyle = {
  minHeight: 44,
  paddingHorizontal: 12,
  borderRadius: 14,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.crimson,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  ...raisedShadow,
}

export const pressedSurface: ViewStyle =
  Platform.OS === 'web'
    ? {
        boxShadow: 'inset 6px 6px 12px #C5CDD8, inset -6px -6px 12px #FFFFFF',
      }
    : {}

export const insetSurface: ViewStyle =
  Platform.OS === 'web'
    ? {
        boxShadow: 'inset 6px 6px 12px #C5CDD8, inset -6px -6px 12px #FFFFFF',
      }
    : {
        borderWidth: 1,
        borderColor: '#D5DCE6',
      }

export function hoverGlow(color: string): ViewStyle {
  if (Platform.OS === 'web') {
    return { boxShadow: `0 0 20px ${color}` }
  }
  return {
    shadowColor: color,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 7,
  }
}
