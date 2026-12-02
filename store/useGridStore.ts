import { create } from 'zustand'
import { io, type Socket } from 'socket.io-client'
import { BACKEND_URL } from '../utils/config'

export type RecordStatus =
  | 'REQUESTED'
  | 'DISCONNECTED_VERIFIED'
  | 'WORK_COMPLETED'
  | 'REENERGIZED'

export interface SafetyProof {
  photoBase64: string
  taggedMessage: string
  timestamp: string
  status?: 'DISCONNECTED_VERIFIED' | 'WORK_COMPLETED'
}

export interface DisconnectProof extends SafetyProof {
  powerHouseOperator: string
  status: 'DISCONNECTED_VERIFIED'
}

export interface CompletionProof extends SafetyProof {
  status: 'WORK_COMPLETED'
}

export interface StationRecord {
  id: string
  linemanName: string
  feederLine: string
  issueMessage: string
  requestedAt: string
  status: RecordStatus
  disconnectProof?: DisconnectProof
  completionProof?: CompletionProof
  reenergizedAt?: string
  syncStatus?: 'SYNCED' | 'LOCAL_ONLY'
}

interface CreateRequestInput {
  linemanName: string
  feederLine: string
  issueMessage: string
}

interface ProofInput {
  photoBase64: string
  taggedMessage: string
  timestamp: string
}

type StationEvent =
  | 'create_request'
  | 'confirm_disconnect'
  | 'confirm_completion'
  | 'reenergize_line'

interface PendingCommand {
  event: StationEvent
  payload: Record<string, string>
}

interface GridState {
  role: 'line-man' | 'power-house' | null
  name: string
  localCode: string
  records: StationRecord[]
  isConnected: boolean
  connectionError: string | null
  setRole: (role: 'line-man' | 'power-house') => void
  setName: (name: string) => void
  setLocalCode: (code: string) => void
  joinStation: () => boolean
  createRequest: (input: CreateRequestInput) => string | null
  confirmDisconnect: (
    requestId: string,
    proof: ProofInput,
    powerHouseOperator: string
  ) => void
  confirmCompletion: (requestId: string, proof: ProofInput) => void
  reenergizeLine: (requestId: string) => void
  resetState: () => void
  validateLocalCode: (code: string) => boolean
}

let stationSocket: Socket | null = null
const pendingCommands: PendingCommand[] = []

const isNumericLocalCode = (code: string) => /^\d+$/.test(code)

const flushPendingCommands = (localCode: string) => {
  if (!stationSocket?.connected) return

  const readyCommands = pendingCommands.filter(
    (command) => command.payload.localCode === localCode
  )
  for (let index = pendingCommands.length - 1; index >= 0; index -= 1) {
    if (pendingCommands[index].payload.localCode === localCode) {
      pendingCommands.splice(index, 1)
    }
  }
  readyCommands.forEach(({ event, payload }) => stationSocket?.emit(event, payload))
}

const joinConnectedStation = (localCode: string) => {
  if (!stationSocket?.connected) return
  stationSocket.emit('join_station', { localCode })
  flushPendingCommands(localCode)
}

const getStationSocket = () => {
  if (stationSocket) return stationSocket

  stationSocket = io(BACKEND_URL, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
  })

  stationSocket.on('connect', () => {
    const localCode = useGridStore.getState().localCode
    useGridStore.setState({ isConnected: true, connectionError: null })
    if (isNumericLocalCode(localCode)) joinConnectedStation(localCode)
  })

  stationSocket.on('disconnect', () => {
    useGridStore.setState({
      isConnected: false,
      connectionError: 'Offline. Updates are saved locally and will sync after reconnecting.',
    })
  })

  stationSocket.on('connect_error', (error: Error) => {
    useGridStore.setState({
      isConnected: false,
      connectionError: `Unable to reach the station server: ${error.message}`,
    })
  })

  stationSocket.on(
    'station_records',
    (payload: { localCode?: string; records?: StationRecord[] }) => {
      const state = useGridStore.getState()
      if (
        payload.localCode !== state.localCode ||
        !Array.isArray(payload.records)
      ) {
        return
      }

      const serverRecords = payload.records.map((record) => ({
        ...record,
        syncStatus: 'SYNCED' as const,
      }))
      const serverIds = new Set(serverRecords.map((record) => record.id))
      const unsyncedRecords = state.records.filter(
        (record) =>
          record.syncStatus === 'LOCAL_ONLY' && !serverIds.has(record.id)
      )
      useGridStore.setState({
        records: [...serverRecords, ...unsyncedRecords],
        connectionError: null,
      })
    }
  )

  stationSocket.on('station_error', (payload: { message?: string }) => {
    useGridStore.setState({
      connectionError: payload.message || 'The station server rejected an update.',
    })
  })

  return stationSocket
}

const sendOrQueue = (event: StationEvent, payload: Record<string, string>) => {
  const socket = getStationSocket()
  if (socket.connected) {
    socket.emit(event, payload)
    return
  }

  pendingCommands.push({ event, payload })
  socket.connect()
}

function updateLocalRecord(
  requestId: string,
  allowedStatus: RecordStatus,
  update: Partial<StationRecord>
) {
  const state = useGridStore.getState()
  const currentRecord = state.records.find((record) => record.id === requestId)
  if (!currentRecord || currentRecord.status !== allowedStatus) {
    useGridStore.setState({
      connectionError: 'This request is not in the correct state for that action.',
    })
    return false
  }

  useGridStore.setState((current) => ({
    records: current.records.map((record) =>
      record.id === requestId
        ? { ...record, ...update, syncStatus: 'LOCAL_ONLY' }
        : record
    ),
    connectionError: null,
  }))
  return true
}

export const useGridStore = create<GridState>((set, get) => ({
  role: null,
  name: '',
  localCode: '',
  records: [],
  isConnected: false,
  connectionError: null,

  setRole: (role) => set({ role }),
  setName: (name) => set({ name }),
  setLocalCode: (code) => set({ localCode: code.replace(/[^0-9]/g, '') }),

  joinStation: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) {
      set({ connectionError: 'Enter a station code containing digits only.' })
      return false
    }

    set({ connectionError: null })
    const socket = getStationSocket()
    if (socket.connected) {
      joinConnectedStation(localCode)
    } else {
      socket.connect()
    }
    return true
  },

  createRequest: ({ linemanName, feederLine, issueMessage }) => {
    const { localCode, validateLocalCode } = get()
    if (
      !validateLocalCode(localCode) ||
      !linemanName.trim() ||
      !feederLine.trim() ||
      !issueMessage.trim()
    ) {
      set({ connectionError: 'A valid station, lineman, feeder, and issue are required.' })
      return null
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    const requestedAt = new Date().toISOString()
    const record: StationRecord = {
      id,
      linemanName: linemanName.trim(),
      feederLine: feederLine.trim(),
      issueMessage: issueMessage.trim(),
      requestedAt,
      status: 'REQUESTED',
      syncStatus: 'LOCAL_ONLY',
    }
    set((state) => ({ records: [record, ...state.records], connectionError: null }))
    sendOrQueue('create_request', {
      localCode,
      requestId: id,
      linemanName: record.linemanName,
      feederLine: record.feederLine,
      issueMessage: record.issueMessage,
      requestedAt,
    })
    return id
  },

  confirmDisconnect: (requestId, proof, powerHouseOperator) => {
    if (!powerHouseOperator.trim()) {
      set({ connectionError: 'Power House operator name is required.' })
      return
    }

    const disconnectProof: DisconnectProof = {
      ...proof,
      powerHouseOperator: powerHouseOperator.trim(),
      status: 'DISCONNECTED_VERIFIED',
    }
    if (!updateLocalRecord(requestId, 'REQUESTED', {
      disconnectProof,
      status: 'DISCONNECTED_VERIFIED',
    })) {
      return
    }

    sendOrQueue('confirm_disconnect', {
      localCode: get().localCode,
      requestId,
      ...proof,
      powerHouseOperator: disconnectProof.powerHouseOperator,
    })
  },

  confirmCompletion: (requestId, proof) => {
    const completionProof: CompletionProof = {
      ...proof,
      status: 'WORK_COMPLETED',
    }
    if (
      !updateLocalRecord(requestId, 'DISCONNECTED_VERIFIED', {
        completionProof,
        status: 'WORK_COMPLETED',
      })
    ) {
      return
    }

    sendOrQueue('confirm_completion', {
      localCode: get().localCode,
      requestId,
      ...proof,
    })
  },

  reenergizeLine: (requestId) => {
    if (!updateLocalRecord(requestId, 'WORK_COMPLETED', { status: 'REENERGIZED' })) {
      return
    }

    sendOrQueue('reenergize_line', {
      localCode: get().localCode,
      requestId,
    })
  },

  resetState: () => {
    pendingCommands.length = 0
    if (stationSocket) {
      stationSocket.removeAllListeners()
      stationSocket.disconnect()
      stationSocket = null
    }
    set({
      role: null,
      name: '',
      localCode: '',
      records: [],
      isConnected: false,
      connectionError: null,
    })
  },

  validateLocalCode: (code) => isNumericLocalCode(code),
}))
