import AsyncStorage from '@react-native-async-storage/async-storage'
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
  photoUri: string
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
  dateLabel: string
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
  photoUri: string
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
  isConnecting: boolean
  connectionError: string | null
  setRole: (role: 'line-man' | 'power-house') => void
  setName: (name: string) => void
  setLocalCode: (code: string) => void
  joinStation: () => boolean
  reconnectStation: () => void
  createRequest: (input: CreateRequestInput) => string | null
  confirmDisconnect: (
    requestId: string,
    proof: ProofInput,
    powerHouseOperator: string
  ) => void
  confirmCompletion: (requestId: string, proof: ProofInput) => void
  reenergizeLine: (requestId: string) => void
  clearActiveSession: () => void
  resetState: () => void
  validateLocalCode: (code: string) => boolean
}

let stationSocket: Socket | null = null
const pendingCommands: PendingCommand[] = []
const recordCacheWrites = new Map<string, Promise<void>>()

const isNumericLocalCode = (code: string) => /^\d+$/.test(code)
const getRecordCacheKey = (localCode: string) =>
  `@jeevaraksha_records_${localCode}`

const formatDateLabel = (timestamp: string) =>
  new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })

const statusRank: Record<RecordStatus, number> = {
  REQUESTED: 0,
  DISCONNECTED_VERIFIED: 1,
  WORK_COMPLETED: 2,
  REENERGIZED: 3,
}

const isRecordStatus = (value: unknown): value is RecordStatus =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(statusRank, value)

const isSafetyProof = (value: unknown): value is SafetyProof =>
  typeof value === 'object' &&
  value !== null &&
  'photoBase64' in value &&
  typeof value.photoBase64 === 'string' &&
  'photoUri' in value &&
  typeof value.photoUri === 'string' &&
  'taggedMessage' in value &&
  typeof value.taggedMessage === 'string' &&
  'timestamp' in value &&
  typeof value.timestamp === 'string'

const isStationRecord = (value: unknown): value is StationRecord =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  'id' in value &&
  typeof value.id === 'string' &&
  'linemanName' in value &&
  typeof value.linemanName === 'string' &&
  'feederLine' in value &&
  typeof value.feederLine === 'string' &&
  'issueMessage' in value &&
  typeof value.issueMessage === 'string' &&
  'requestedAt' in value &&
  typeof value.requestedAt === 'string' &&
  'status' in value &&
  isRecordStatus(value.status) &&
  (!('dateLabel' in value) || typeof value.dateLabel === 'string') &&
  (!('syncStatus' in value) ||
    value.syncStatus === 'SYNCED' ||
    value.syncStatus === 'LOCAL_ONLY') &&
  (!('disconnectProof' in value) ||
    value.disconnectProof === undefined ||
    (isSafetyProof(value.disconnectProof) &&
      'powerHouseOperator' in value.disconnectProof &&
      typeof value.disconnectProof.powerHouseOperator === 'string')) &&
  (!('completionProof' in value) ||
    value.completionProof === undefined ||
    isSafetyProof(value.completionProof))

const mergeRecords = (
  serverRecords: StationRecord[],
  localRecords: StationRecord[]
) => {
  const merged = new Map(localRecords.map((record) => [record.id, record]))

  for (const serverRecord of serverRecords) {
    const localRecord = merged.get(serverRecord.id)
    if (
      localRecord?.syncStatus === 'LOCAL_ONLY' &&
      statusRank[localRecord.status] > statusRank[serverRecord.status]
    ) {
      continue
    }
    merged.set(serverRecord.id, serverRecord)
  }

  return [...merged.values()].sort(
    (left, right) => Date.parse(right.requestedAt) - Date.parse(left.requestedAt)
  )
}

const persistRecords = (localCode: string, records: StationRecord[]) => {
  const key = getRecordCacheKey(localCode)
  const serializedRecords = JSON.stringify(records)
  const previousWrite = recordCacheWrites.get(localCode) || Promise.resolve()
  const write = previousWrite
    .catch(() => undefined)
    .then(() => AsyncStorage.setItem(key, serializedRecords))

  recordCacheWrites.set(localCode, write)
  void write.catch((error: unknown) => {
    if (useGridStore.getState().localCode !== localCode) return
    const message = error instanceof Error ? error.message : 'Unknown storage error.'
    useGridStore.setState({
      connectionError: `Unable to save local station records: ${message}`,
    })
  })
}

const restoreRecords = async (localCode: string) => {
  const cachedValue = await AsyncStorage.getItem(getRecordCacheKey(localCode))
  if (cachedValue === null) return

  const parsedValue: unknown = JSON.parse(cachedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('The saved station records are not a valid list.')
  }

  const cachedRecords = parsedValue.map((value: unknown) => {
    if (!isStationRecord(value)) {
      throw new Error('A saved station record is missing required fields.')
    }

    return {
      ...value,
      dateLabel: value.dateLabel || formatDateLabel(value.requestedAt),
      syncStatus: value.syncStatus || 'SYNCED',
    }
  })

  const state = useGridStore.getState()
  if (state.localCode !== localCode) return

  const records = mergeRecords(state.records, cachedRecords)
  useGridStore.setState({ records })
  persistRecords(localCode, records)
}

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
    transports: ['polling', 'websocket'],
    upgrade: true,
    rememberUpgrade: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 5000,
    timeout: 60000,
  })

  stationSocket.on('connect', () => {
    const localCode = useGridStore.getState().localCode
    useGridStore.setState({
      isConnected: true,
      isConnecting: false,
      connectionError: null,
    })
    if (isNumericLocalCode(localCode)) joinConnectedStation(localCode)
  })

  stationSocket.on('disconnect', () => {
    useGridStore.setState({
      isConnected: false,
      isConnecting: stationSocket?.active ?? false,
      connectionError: 'Offline. Updates are saved locally and will sync after reconnecting.',
    })
  })

  stationSocket.on('connect_error', (error: Error) => {
    useGridStore.setState({
      isConnected: false,
      isConnecting: stationSocket?.active ?? true,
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
        dateLabel: record.dateLabel || formatDateLabel(record.requestedAt),
        syncStatus: 'SYNCED' as const,
      }))
      const records = mergeRecords(serverRecords, state.records)
      useGridStore.setState({
        records,
        connectionError: null,
      })
      persistRecords(state.localCode, records)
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
  useGridStore.setState({ isConnected: false, isConnecting: true })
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

  const records = state.records.map((record) =>
    record.id === requestId
      ? { ...record, ...update, syncStatus: 'LOCAL_ONLY' as const }
      : record
  )
  useGridStore.setState({
    records,
    connectionError: null,
  })
  persistRecords(state.localCode, records)
  return true
}

export const useGridStore = create<GridState>((set, get) => ({
  role: null,
  name: '',
  localCode: '',
  records: [],
  isConnected: false,
  isConnecting: false,
  connectionError: null,

  setRole: (role) => set({ role }),
  setName: (name) => set({ name }),
  setLocalCode: (code) => {
    const localCode = code.replace(/[^0-9]/g, '')
    set((state) =>
      state.localCode === localCode
        ? { localCode }
        : { localCode, records: [] }
    )
  },

  joinStation: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) {
      set({ connectionError: 'Enter a station code containing digits only.' })
      return false
    }

    set({ connectionError: null })
    void restoreRecords(localCode).catch((error: unknown) => {
      if (get().localCode !== localCode) return
      const message = error instanceof Error ? error.message : 'Unknown storage error.'
      set({ connectionError: `Unable to load local station records: ${message}` })
    })
    const socket = getStationSocket()
    if (socket.connected) {
      set({ isConnecting: false })
      joinConnectedStation(localCode)
    } else {
      set({ isConnected: false, isConnecting: true })
      socket.connect()
    }
    return true
  },

  reconnectStation: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) return

    const socket = getStationSocket()
    if (socket.connected) {
      joinConnectedStation(localCode)
      return
    }

    set({ isConnected: false, isConnecting: true, connectionError: null })
    socket.connect()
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
      dateLabel: formatDateLabel(requestedAt),
      status: 'REQUESTED',
      syncStatus: 'LOCAL_ONLY',
    }
    const records = [record, ...get().records]
    set({ records, connectionError: null })
    persistRecords(localCode, records)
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
    if (!updateLocalRecord(requestId, 'WORK_COMPLETED', {
      status: 'REENERGIZED',
      reenergizedAt: new Date().toISOString(),
    })) {
      return
    }

    sendOrQueue('reenergize_line', {
      localCode: get().localCode,
      requestId,
    })
  },

  clearActiveSession: () => {
    set({ role: null, name: '', localCode: '' })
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
      isConnecting: false,
      connectionError: null,
    })
  },

  validateLocalCode: (code) => isNumericLocalCode(code),
}))
