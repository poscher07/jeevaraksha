import { create } from 'zustand'

export interface AuditRecord {
  id: string
  linemanName: string
  lineNumber: string
  issueMessage: string
  requestTimestamp: string
}

interface GridState {
  role: 'line-man' | 'power-house' | null
  name: string
  localCode: string
  records: AuditRecord[]
  
  setRole: (role: 'line-man' | 'power-house') => void
  setName: (name: string) => void
  setLocalCode: (code: string) => void
  addRecord: (record: AuditRecord) => void
  resetState: () => void
  validateLocalCode: (code: string) => boolean
}

export const useGridStore = create<GridState>((set, get) => ({
  role: null,
  name: '',
  localCode: '',
  records: [],

  setRole: (role) => set({ role }),

  setName: (name) => set({ name }),

  setLocalCode: (code) => {
    const cleanedCode = code.replace(/[^0-9]/g, '')
    set({ localCode: cleanedCode })
  },

  addRecord: (record) => set((state) => ({ records: [record, ...state.records] })),

  resetState: () => set({ role: null, name: '', localCode: '', records: [] }),

  validateLocalCode: (code: string) => {
    return /^[0-9]+$/.test(code)
  }
}))