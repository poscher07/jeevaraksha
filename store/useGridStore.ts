import create from 'zustand'

interface GridState {
  role: 'line-man' | 'power-house' | null
  name: string
  localCode: string
  
  setRole: (role: 'line-man' | 'power-house') => void
  setName: (name: string) => void
  setLocalCode: (code: string) => void
  resetState: () => void
  validateLocalCode: (code: string) => boolean
}

export const useGridStore = create<GridState>((set, get) => ({
  role: null,
  name: '',
  localCode: '',

  setRole: (role) => set({ role }),

  setName: (name) => set({ name: name.trim() }),

  setLocalCode: (code) => {
    // Strict digit-only validation: remove all non-numeric characters
    const cleanedCode = code.replace(/[^0-9]/g, '')
    set({ localCode: cleanedCode })
  },

  resetState: () => set({ role: null, name: '', localCode: '' }),

  validateLocalCode: (code: string) => {
    // Must be numeric only, at least 1 digit
    return /^[0-9]+$/.test(code)
  }
}))